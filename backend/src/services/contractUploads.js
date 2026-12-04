import { createHash, randomUUID } from 'node:crypto'
import { Worker } from 'node:worker_threads'
import { date, fail, id, transaction } from './agentAccess.js'
import { scopedCase } from './agentOperations.js'

export const pdfLimit = 10 * 1024 * 1024

function extractClause(pdf) {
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

export async function listContractSeries(db, actor, code) {
  const record = await scopedCase(db, actor, code)
  const { rows } = await db.query(
    `SELECT DISTINCT ON (titulo) id_documento::text AS id, titulo AS title,
       version, fecha_vigencia_inicio::text AS "validFrom"
     FROM public.documentos WHERE id_expediente = $1 AND categoria = 'contrato'
       AND nivel_acceso = 'cliente'
     ORDER BY titulo, version DESC`, [record.id_expediente],
  )
  return rows
}

export async function uploadContract(pool, actor, code, query, pdf) {
  const baseId = id(query.base)
  const validity = date(query.desde)
  if (!Buffer.isBuffer(pdf) || pdf.length > pdfLimit || !/^%PDF-\d\.\d[\r\n]/.test(pdf.subarray(0, 12).toString('ascii'))) {
    fail(415, 'Elegí un archivo PDF válido.')
  }
  const hash = createHash('sha256').update(pdf).digest('hex')
  const clause = await extractClause(pdf)

  return transaction(pool, async db => {
    // Serialize writers and verify the assignment again before modifying the case.
    const { rows: [record] } = await db.query(
      `SELECT id_expediente FROM public.expedientes
       WHERE codigo_caso = $1 AND id_abogado_responsable = $2 FOR UPDATE`, [code, actor.userId],
    )
    if (!record) fail(404, 'El expediente no está disponible.')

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
       ORDER BY d.version DESC LIMIT 1`, [record.id_expediente, baseId, hash],
    )
    if (!latest || latest.nivel_acceso !== 'cliente') fail(404, 'El contrato no está disponible.')
    if (latest.id !== baseId || latest.duplicate || validity <= latest.inicio) {
      fail(409, 'La versión, el PDF o la fecha de vigencia ya no están disponibles. Actualizá el historial.')
    }

    const indexed = Boolean(clause.text)
    const { rows: [document] } = await db.query(
      `INSERT INTO public.documentos (id_expediente, titulo, categoria, version, fecha_vigencia_inicio,
          estado_vigencia, estado_indexacion, nivel_acceso, ruta_archivo, subido_por, motivo_revision)
       VALUES ($1, $2, 'contrato', $3, $4, $5, $6, 'cliente', $7, $8, $9)
       RETURNING id_documento::text AS id, version, estado_indexacion AS "indexStatus",
         motivo_revision AS "reviewReason"`,
      [record.id_expediente, latest.titulo, latest.version + 1, validity,
        indexed ? 'vigente' : 'borrador', indexed ? 'indexado' : 'pendiente',
        `privado/contratos/${randomUUID()}`, actor.userId, clause.reason ?? null],
    )
    await db.query('INSERT INTO lexinorma_private.contratos_pdf VALUES ($1, $2, $3)', [document.id, hash, pdf])

    if (indexed) {
      await db.query(
        `UPDATE public.documentos SET fecha_vigencia_fin = $3::date - 1
         WHERE id_expediente = $1 AND titulo = $2 AND categoria = 'contrato'
           AND nivel_acceso = 'cliente' AND estado_vigencia IN ('vigente', 'historico')
           AND estado_indexacion = 'indexado' AND fecha_vigencia_inicio < $3::date
           AND (fecha_vigencia_fin IS NULL OR fecha_vigencia_fin >= $3::date)`,
        [record.id_expediente, latest.titulo, validity],
      )
      await db.query(
        `INSERT INTO public.fragmentos_rag (id_documento, numero_seccion, contenido_texto, pagina_pdf)
         VALUES ($1, '4', $2, $3)`, [document.id, clause.text, clause.page],
      )
    }
    return document
  })
}
