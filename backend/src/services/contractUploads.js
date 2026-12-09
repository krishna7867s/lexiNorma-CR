import { createHash, randomUUID } from 'node:crypto'
import { Worker } from 'node:worker_threads'
import { date, fail, field, id, transaction } from './agentAccess.js'
import { scopedCase } from './agentOperations.js'
import { assignedCollaborator } from './caseAccess.js'
import { readDocxText } from './contractDocx.js'
import { splitContractSections } from './contractSections.js'

export const contractLimit = 10 * 1024 * 1024
export const contractMedia = {
  'application/pdf': 'pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'text/plain': 'txt',
}

function extractPdfSections(pdf) {
  return new Promise(resolve => {
    const worker = new Worker(new URL('./contractPdfWorker.js', import.meta.url), {
      workerData: Uint8Array.from(pdf),
      resourceLimits: { maxOldGenerationSizeMb: 128 },
    })
    const failed = { reason: 'extraccion_fallida' }
    const timer = setTimeout(() => finish(failed), 15000)

    function finish(result) {
      clearTimeout(timer)
      resolve(result)
      void worker.terminate()
    }

    worker.once('message', finish)
    worker.once('error', () => finish(failed))
    worker.once('exit', () => finish(failed))
  })
}

async function extractSections(bytes, format) {
  if (format === 'pdf') return extractPdfSections(bytes)
  let text
  try {
    if (format === 'docx') {
      text = await readDocxText(bytes)
    } else {
      text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
      if (/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F-\x9F]/u.test(text) || /^%PDF-/u.test(text)) {
        throw new Error('Contenido binario')
      }
    }
  } catch {
    fail(415, format === 'docx' ? 'Elegí un documento DOCX válido.' : 'Elegí un archivo TXT de texto plano en UTF-8.')
  }
  if (text.length > 250000) return { reason: 'extraccion_fallida' }
  return splitContractSections(text.split(/\r\n?|\n/u).map(line => ({ text: line.trim(), page: null })))
}

export async function listContractSeries(db, actor, code) {
  const record = await scopedCase(db, actor, code)
  const { rows } = await db.query(
    `SELECT DISTINCT ON (d.titulo) d.id_documento::text AS id, d.titulo AS title,
       d.version, d.fecha_vigencia_inicio::text AS "validFrom",
       d.estado_indexacion AS "indexStatus", d.motivo_revision AS "reviewReason", p.formato AS format
     FROM public.documentos d LEFT JOIN lexinorma_private.contratos_pdf p USING (id_documento)
     WHERE d.id_expediente = $1 AND d.categoria = 'contrato' AND d.nivel_acceso = 'cliente'
     ORDER BY d.titulo, d.version DESC`, [record.id_expediente],
  )
  return rows
}

async function lockAssignedCase(db, actor, code) {
  const { rows: [record] } = await db.query(
    `SELECT id_expediente, estado FROM public.expedientes e
     WHERE codigo_caso = $1 AND ($3 = 'Administrador' OR ${assignedCollaborator('$2')}) FOR UPDATE`,
    [code, actor.userId, actor.role],
  )
  if (!record) fail(404, 'El expediente no está disponible.')
  if (record.estado.toLowerCase() === 'cerrado') fail(409, 'El expediente cerrado es de solo lectura.')
  return record.id_expediente
}

async function indexVersion(db, caseId, title, validity, documentId, sections) {
  await db.query(
    `UPDATE public.documentos SET fecha_vigencia_fin = $3::date - 1
     WHERE id_expediente = $1 AND titulo = $2 AND categoria = 'contrato'
       AND nivel_acceso = 'cliente' AND estado_vigencia IN ('vigente', 'historico')
       AND estado_indexacion = 'indexado' AND fecha_vigencia_inicio < $3::date
       AND (fecha_vigencia_fin IS NULL OR fecha_vigencia_fin >= $3::date)`,
    [caseId, title, validity],
  )
  await db.query(
    `INSERT INTO public.fragmentos_rag (id_documento, numero_seccion, contenido_texto, pagina_pdf)
     SELECT $1, number, text, page FROM jsonb_to_recordset($2::jsonb) AS section(number text, text text, page integer)`,
    [documentId, JSON.stringify(sections)],
  )
}

export async function publishContract(pool, actor, code, versionId, body) {
  const documentId = id(versionId)
  const text = field(body.texto, 20000, 'texto de la cláusula 4')
  if (!/^cl[áa]usula\s+4[.():\s–—-]+[\p{L}\p{N}]/iu.test(text) || body.confirmar !== true) {
    fail(400, 'Ingresá el texto con el encabezado Cláusula 4 y confirmá la revisión.')
  }
  return transaction(pool, async db => {
    const caseId = await lockAssignedCase(db, actor, code)
    const { rows: [version] } = await db.query(
      `SELECT d.titulo, d.version, d.fecha_vigencia_inicio::text AS inicio,
         d.estado_vigencia, d.estado_indexacion, d.motivo_revision, p.formato,
         EXISTS (
           SELECT 1 FROM public.documentos newer
           WHERE newer.id_expediente = d.id_expediente AND newer.titulo = d.titulo
             AND newer.categoria = d.categoria AND newer.version > d.version
             AND newer.estado_indexacion = 'indexado'
             AND newer.estado_vigencia IN ('vigente', 'historico')
         ) AS superseded
       FROM public.documentos d JOIN lexinorma_private.contratos_pdf p USING (id_documento)
       WHERE d.id_documento = $1 AND d.id_expediente = $2
         AND d.categoria = 'contrato' AND d.nivel_acceso = 'cliente'`, [documentId, caseId],
    )
    if (!version) fail(404, 'La versión no está disponible.')
    if (version.estado_vigencia !== 'borrador' || version.estado_indexacion !== 'pendiente' ||
        version.motivo_revision !== 'clausula_4_no_identificada' || version.superseded) {
      fail(409, 'La versión no admite publicación manual. Actualizá el historial.')
    }

    const page = version.formato === 'pdf' ? body.pagina : null
    if (version.formato === 'pdf' && (!Number.isSafeInteger(page) || page < 1 || page > 80)) {
      fail(400, 'Ingresá un número de página de 1 a 80.')
    }
    await indexVersion(db, caseId, version.titulo, version.inicio, documentId, [{ number: '4', text, page }])
    await db.query(
      `UPDATE public.documentos SET estado_indexacion = 'indexado', estado_vigencia = 'vigente',
         motivo_revision = NULL WHERE id_documento = $1`, [documentId],
    )
    return { id: documentId, version: version.version, indexStatus: 'indexado' }
  })
}

export async function retryContractIndex(pool, actor, code, versionId) {
  const documentId = id(versionId)
  const record = await scopedCase(pool, actor, code)
  const { rows: [source] } = await pool.query(
    `SELECT p.bytes, p.formato, d.estado_vigencia, d.estado_indexacion
     FROM lexinorma_private.contratos_pdf p JOIN public.documentos d USING (id_documento)
     WHERE d.id_documento = $1 AND d.id_expediente = $2 AND d.categoria = 'contrato' AND d.nivel_acceso = 'cliente'`,
    [documentId, record.id_expediente],
  )
  if (!source) fail(404, 'La versión no está disponible.')
  if (source.estado_vigencia !== 'borrador' || source.estado_indexacion !== 'pendiente') {
    fail(409, 'Esta versión no admite reintentos de indexación.')
  }
  const extraction = await extractSections(source.bytes, source.formato)

  return transaction(pool, async db => {
    const caseId = await lockAssignedCase(db, actor, code)
    const { rows: [version] } = await db.query(
      `SELECT d.titulo, d.version, d.fecha_vigencia_inicio::text AS inicio, d.estado_vigencia, d.estado_indexacion,
         EXISTS (SELECT 1 FROM public.documentos newer WHERE newer.id_expediente = d.id_expediente
           AND newer.titulo = d.titulo AND newer.categoria = d.categoria AND newer.version > d.version
           AND newer.estado_indexacion = 'indexado' AND newer.estado_vigencia IN ('vigente', 'historico')) AS superseded
       FROM public.documentos d WHERE d.id_documento = $1 AND d.id_expediente = $2`, [documentId, caseId],
    )
    if (!version) fail(404, 'La versión no está disponible.')
    if (version.estado_vigencia !== 'borrador' || version.estado_indexacion !== 'pendiente' || version.superseded) {
      fail(409, 'Esta versión no admite reintentos de indexación.')
    }
    const indexed = Boolean(extraction.sections)
    if (indexed) await indexVersion(db, caseId, version.titulo, version.inicio, documentId, extraction.sections)
    const { rows: [updated] } = await db.query(
      `UPDATE public.documentos SET estado_indexacion = $2, estado_vigencia = $3, motivo_revision = $4
       WHERE id_documento = $1 RETURNING id_documento::text AS id, version, estado_indexacion AS "indexStatus",
       motivo_revision AS "reviewReason"`,
      [documentId, indexed ? 'indexado' : 'pendiente', indexed ? 'vigente' : 'borrador', extraction.reason ?? null],
    )
    return updated
  })
}

export async function uploadContract(pool, actor, code, query, bytes, format) {
  const baseId = id(query.base)
  const validity = date(query.desde)
  if (!Buffer.isBuffer(bytes) || !bytes.length || bytes.length > contractLimit) fail(415, 'Elegí un archivo válido.')
  if (format === 'pdf' && !/^%PDF-\d\.\d[\r\n]/.test(bytes.subarray(0, 12).toString('ascii'))) {
    fail(415, 'Elegí un archivo PDF válido.')
  }
  const hash = createHash('sha256').update(bytes).digest('hex')
  const extraction = await extractSections(bytes, format)

  return transaction(pool, async db => {
    // Serialize writers and verify the assignment again before modifying the case.
    const caseId = await lockAssignedCase(db, actor, code)

    const { rows: [latest] } = await db.query(
      `SELECT d.id_documento::text AS id, d.titulo, d.version, d.nivel_acceso,
         d.fecha_vigencia_inicio::text AS inicio,
         EXISTS (
           SELECT 1 FROM lexinorma_private.contratos_pdf p JOIN public.documentos v USING (id_documento)
           WHERE v.id_expediente = d.id_expediente AND v.titulo = d.titulo
             AND v.categoria = 'contrato' AND p.sha256 = $3
         ) AS duplicate
       FROM public.documentos d
       WHERE d.id_expediente = $1 AND d.categoria = 'contrato'
         AND d.titulo = (SELECT titulo FROM public.documentos
                         WHERE id_documento = $2 AND id_expediente = $1
                           AND categoria = 'contrato' AND nivel_acceso = 'cliente')
       ORDER BY d.version DESC LIMIT 1`, [caseId, baseId, hash],
    )
    if (!latest || latest.nivel_acceso !== 'cliente') fail(404, 'El contrato no está disponible.')
    if (latest.id !== baseId || latest.duplicate || validity <= latest.inicio) {
      fail(409, 'La versión, el archivo o la fecha de vigencia ya no están disponibles. Actualizá el historial.')
    }

    const indexed = Boolean(extraction.sections)
    const { rows: [document] } = await db.query(
      `INSERT INTO public.documentos (id_expediente, titulo, categoria, version, fecha_vigencia_inicio,
          estado_vigencia, estado_indexacion, nivel_acceso, ruta_archivo, subido_por, motivo_revision)
       VALUES ($1, $2, 'contrato', $3, $4, $5, $6, 'cliente', $7, $8, $9)
       RETURNING id_documento::text AS id, version, estado_indexacion AS "indexStatus",
         motivo_revision AS "reviewReason"`,
      [caseId, latest.titulo, latest.version + 1, validity,
        indexed ? 'vigente' : 'borrador', indexed ? 'indexado' : 'pendiente',
        `privado/contratos/${randomUUID()}`, actor.userId, extraction.reason ?? null],
    )
    await db.query(
      'INSERT INTO lexinorma_private.contratos_pdf (id_documento, sha256, bytes, formato) VALUES ($1, $2, $3, $4)',
      [document.id, hash, bytes, format],
    )

    if (indexed) await indexVersion(db, caseId, latest.titulo, validity, document.id, extraction.sections)
    return document
  })
}
