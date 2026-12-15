// Importa el catálogo normativo de SINALEVI (LawCodex, formato Markdown) a PostgreSQL.
// Uso:
//   node scripts/importarCatalogoLeyes.js <ruta-al-zip> [--aplicar]
// Sin --aplicar solo lee y valida el archivo; no escribe en la base de datos.
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { realpath } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import yauzl from 'yauzl'
import { createDatabasePool } from '../src/config/database.js'

const estados = new Map([
  ['in_force', 'vigente'], ['vigente', 'vigente'],
  ['repealed', 'derogada'], ['derogada', 'derogada'], ['derogado', 'derogada'],
])
// SINALEVI ubica el SCIJ 7306 en su colección oficial NOVIGEN, aunque la ficha
// exportada por LawCodex lo marca in_force. Evita reintroducir esa clasificación errónea.
const estadoCorregidoPorScij = new Map([[7306, 'derogada']])
const articleHeading = /^#{1,6}\s+Art[ií]culo\s+(\S+)/i

export function parseFrontMatter(markdown) {
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/)
  if (!match) return { meta: {}, body: markdown }
  const meta = {}
  for (const line of match[1].split(/\r?\n/)) {
    const pair = line.match(/^([a-z_]+):\s*(.*)$/)
    if (pair) meta[pair[1]] = pair[2].replace(/^['"]|['"]$/g, '').trim()
  }
  return { meta, body: markdown.slice(match[0].length) }
}

// Separa una ley en fragmentos: preámbulo, un fragmento por artículo o el texto completo.
export function splitArticles(body) {
  const chunks = []
  let label = 'Preámbulo'
  let lines = []
  const flush = () => {
    const texto = lines.join('\n').trim()
    if (texto) chunks.push({ etiqueta: label, texto })
  }
  for (const line of body.split(/\r?\n/)) {
    const heading = line.match(articleHeading)
    if (heading) {
      flush()
      label = `Artículo ${heading[1]}`
      lines = []
    } else {
      lines.push(line)
    }
  }
  flush()
  if (!chunks.length) return []
  return chunks.map((chunk, orden) => ({ orden, ...chunk }))
}

export function toLaw(path, markdown, fechaExtraccion) {
  const { meta, body } = parseFrontMatter(markdown)
  const scij = Number(meta.scij_id)
  if (!Number.isSafeInteger(scij) || !meta.identifier || !meta.title || !meta.source) {
    throw new Error(`Ficha incompleta en ${path}`)
  }
  const estado = estadoCorregidoPorScij.get(scij) ?? estados.get(meta.status) ?? 'sin_confirmar'
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(meta.date ?? '') ? meta.date : null
  const articles = splitArticles(body)
  if (!articles.length) throw new Error(`Ficha sin texto en ${path}`)
  return {
    law: {
      scij_id: scij,
      identificador: meta.identifier,
      titulo: meta.title,
      tipo: meta.type || 'act',
      fecha_norma: fecha,
      estado,
      version: meta.version || null,
      fuente_url: meta.source,
      fecha_extraccion: /^\d{4}-\d{2}-\d{2}$/.test(meta.retrieved ?? '') ? meta.retrieved : fechaExtraccion,
      ruta_origen: path,
    },
    articles,
    fechaFuente: /^\d{4}-\d{2}-\d{2}$/.test(meta.retrieved ?? '') ? meta.retrieved : null,
  }
}

function openZip(zipPath) {
  return new Promise((done, fail) => yauzl.open(zipPath, { lazyEntries: true }, (error, file) =>
    error ? fail(error) : done(file)))
}

// Recorre el ZIP entrada por entrada y entrega solo los archivos de leyes (leyes/<año>/*.md).
async function* markdownEntries(zipPath) {
  let zip
  try { zip = await openZip(zipPath) }
  catch {
    const error = new Error('No se pudo abrir el ZIP. Revisá que sea un archivo íntegro del catálogo SINALEVI.')
    error.status = 422
    error.details = { fase: 'lectura_zip' }
    throw error
  }
  let uncompressedTotal = 0
  try {
    while (true) {
      const entry = await new Promise((done, fail) => {
        const onEntry = value => { zip.removeListener('end', onEnd); zip.removeListener('error', fail); done(value) }
        const onEnd = () => { zip.removeListener('entry', onEntry); zip.removeListener('error', fail); done(null) }
        zip.once('entry', onEntry)
        zip.once('end', onEnd)
        zip.once('error', fail)
        zip.readEntry()
      })
      if (!entry) return
      if (!/^cr-master\/leyes\/\d{4}\/[^/]+\.md$/.test(entry.fileName)) continue
      uncompressedTotal += entry.uncompressedSize
      if (entry.uncompressedSize > 10 * 1024 * 1024 || uncompressedTotal > 1024 * 1024 * 1024) {
        throw new Error('El ZIP excede los límites de contenido sin comprimir.')
      }
      const stream = await new Promise((done, fail) => zip.openReadStream(entry, (error, value) =>
        error ? fail(error) : done(value)))
      const chunks = []
      for await (const chunk of stream) chunks.push(chunk)
      yield { path: entry.fileName, markdown: Buffer.concat(chunks).toString('utf8') }
    }
  } catch (cause) {
    if (cause.status) throw cause
    const error = new Error('No se pudo leer el ZIP. Verificá su integridad y que no exceda los límites permitidos.')
    error.status = 422
    error.details = { fase: 'lectura_zip' }
    throw error
  } finally {
    zip.close()
  }
}

// Inserta un lote de leyes en una sola transacción: una consulta para las fichas y otra para los artículos.
async function insertBatch(db, batch) {
  const laws = batch.map(({ law }) => law)
  await db.query(`INSERT INTO public.catalogo_leyes (scij_id, identificador, titulo, tipo, fecha_norma, estado,
      version, fuente_url, fecha_extraccion, ruta_origen)
    SELECT * FROM unnest($1::bigint[], $2::text[], $3::text[], $4::text[], $5::date[], $6::text[],
      $7::text[], $8::text[], $9::date[], $10::text[])
    ON CONFLICT (scij_id) DO UPDATE SET identificador = EXCLUDED.identificador, titulo = EXCLUDED.titulo,
      tipo = EXCLUDED.tipo, fecha_norma = EXCLUDED.fecha_norma, estado = EXCLUDED.estado,
      version = EXCLUDED.version, fuente_url = EXCLUDED.fuente_url,
      fecha_extraccion = EXCLUDED.fecha_extraccion, ruta_origen = EXCLUDED.ruta_origen`, [
    laws.map(l => l.scij_id), laws.map(l => l.identificador), laws.map(l => l.titulo), laws.map(l => l.tipo),
    laws.map(l => l.fecha_norma), laws.map(l => l.estado), laws.map(l => l.version), laws.map(l => l.fuente_url),
    laws.map(l => l.fecha_extraccion), laws.map(l => l.ruta_origen),
  ])
  const ids = [...new Set(laws.map(l => l.scij_id))]
  await db.query('DELETE FROM public.catalogo_articulos WHERE scij_id = ANY($1::bigint[])', [ids])
  const rows = batch.flatMap(({ law, articles }) => articles.map(a => ({ scij: law.scij_id, ...a })))
  if (rows.length) {
    await db.query(`INSERT INTO public.catalogo_articulos (scij_id, orden, etiqueta, texto)
      SELECT * FROM unnest($1::bigint[], $2::int[], $3::text[], $4::text[])`,
    [rows.map(r => r.scij), rows.map(r => r.orden), rows.map(r => r.etiqueta), rows.map(r => r.texto)])
  }
}

const batchSize = 100

function emptyCounts() {
  return { leyes: 0, articulos: 0, vigente: 0, derogada: 0, sin_confirmar: 0, errores: 0, sinFechaFuente: 0 }
}

export async function inspectLawArchive(zipPath) {
  const fechaExtraccion = new Date().toISOString().slice(0, 10)
  const counts = emptyCounts()
  let fechaMasAntigua = null
  let fechaMasReciente = null
  const seenScijIds = new Set()
  const seenPaths = new Set()
  for await (const { path, markdown } of markdownEntries(zipPath)) {
    try {
      const parsed = toLaw(path, markdown, fechaExtraccion)
      if (seenScijIds.has(parsed.law.scij_id)) throw new Error(`SCIJ duplicado ${parsed.law.scij_id} en ${path}`)
      if (seenPaths.has(path)) throw new Error(`Ruta duplicada en el ZIP: ${path}`)
      seenScijIds.add(parsed.law.scij_id)
      seenPaths.add(path)
      counts.leyes += 1
      counts.articulos += parsed.articles.length
      counts[parsed.law.estado] += 1
      if (!parsed.fechaFuente) counts.sinFechaFuente += 1
      else {
        if (!fechaMasAntigua || parsed.fechaFuente < fechaMasAntigua) fechaMasAntigua = parsed.fechaFuente
        if (!fechaMasReciente || parsed.fechaFuente > fechaMasReciente) fechaMasReciente = parsed.fechaFuente
      }
    } catch (error) {
      counts.errores += 1
      if (counts.errores <= 5) console.error(error.message)
    }
  }
  if (!counts.leyes) {
    const error = new Error('El ZIP no contiene fichas Markdown reconocibles de SINALEVI.')
    error.status = 422
    error.details = { fase: 'inventario', normas: 0, articulos: 0 }
    throw error
  }
  return { ...counts, fechaMasAntigua, fechaMasReciente }
}

export function validateLawArchiveInspection(inspection, { maxAgeDays = 45, now = new Date() } = {}) {
  const details = {
    normas: inspection.leyes, articulos: inspection.articulos,
    fichas_con_error: inspection.errores, fichas_sin_fecha: inspection.sinFechaFuente,
    extraccion_mas_antigua: inspection.fechaMasAntigua, extraccion_mas_reciente: inspection.fechaMasReciente,
  }
  if (inspection.errores) {
    const error = new Error('El ZIP no supera la validación mínima del catálogo normativo.')
    error.status = 422
    error.details = details
    throw error
  }
  if (inspection.leyes < 20_000 || inspection.articulos < 100_000) {
    const error = new Error(`Cobertura insuficiente: ${inspection.leyes} normas y ${inspection.articulos} artículos. Se requieren al menos 20.000 y 100.000; no se modificó el catálogo.`)
    error.status = 422
    error.details = details
    throw error
  }
  if (inspection.sinFechaFuente || !inspection.fechaMasAntigua) {
    const error = new Error('El ZIP no permite verificar la fecha de extracción de todas las normas.')
    error.status = 422
    error.details = details
    throw error
  }
  const ageDays = Math.floor((Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) -
    Date.parse(`${inspection.fechaMasAntigua}T00:00:00.000Z`)) / 86_400_000)
  if (!Number.isFinite(ageDays) || ageDays < 0 || ageDays > maxAgeDays) {
    const error = new Error(`El catálogo está desactualizado: su extracción más antigua es ${inspection.fechaMasAntigua}.`)
    error.status = 422
    error.details = details
    throw error
  }
}

export async function importLawArchive(zipPath, pool, { sourceName, maxAgeDays = 45 } = {}) {
  const hasher = createHash('sha256')
  for await (const chunk of createReadStream(zipPath)) hasher.update(chunk)
  const sha256 = hasher.digest('hex')
  const inspection = await inspectLawArchive(zipPath)
  validateLawArchiveInspection(inspection, { maxAgeDays })
  const db = await pool.connect()
  try {
    await db.query('BEGIN')
    await db.query("SELECT pg_advisory_xact_lock(hashtextextended('lexinorma_catalogo_normativo', 0))")
    const { rows: [existing] } = await db.query(
      'SELECT id_importacion::text AS id FROM public.importaciones_catalogo_normativo WHERE sha256 = $1', [sha256])
    if (existing) {
      await db.query('ROLLBACK')
      return { duplicada: true, sha256, ...inspection }
    }

    const fechaExtraccion = new Date().toISOString().slice(0, 10)
    let batch = []
    const importedIds = []
    const flush = async () => {
      if (!batch.length) return
      importedIds.push(...batch.map(({ law }) => law.scij_id))
      await insertBatch(db, batch)
      batch = []
    }
    for await (const { path, markdown } of markdownEntries(zipPath)) {
      const parsed = toLaw(path, markdown, fechaExtraccion)
      batch.push(parsed)
      if (batch.length >= batchSize) await flush()
    }
    await flush()
    await db.query('DELETE FROM public.catalogo_leyes WHERE NOT (scij_id = ANY($1::bigint[]))', [importedIds])
    await db.query(`INSERT INTO public.importaciones_catalogo_normativo
      (sha256, nombre_archivo, cantidad_normas, cantidad_articulos, fecha_extraccion_minima, fecha_extraccion_maxima)
      VALUES ($1, $2, $3, $4, $5, $6)`, [sha256, sourceName || 'catalogo-sinalevi.zip', inspection.leyes,
      inspection.articulos, inspection.fechaMasAntigua, inspection.fechaMasReciente])
    await db.query('COMMIT')
    return { duplicada: false, sha256, ...inspection }
  } catch (error) {
    await db.query('ROLLBACK')
    throw error
  } finally {
    db.release()
  }
}

async function main() {
  const [zipArg, flag] = process.argv.slice(2)
  if (!zipArg) throw new Error('Indicá la ruta al ZIP de LawCodex.')
  const zipPath = await realpath(resolve(zipArg))
  const apply = flag === '--aplicar'
  const pool = apply ? createDatabasePool() : null
  try {
    if (apply) {
      const result = await importLawArchive(zipPath, pool, { sourceName: zipArg, maxAgeDays: 3650 })
      console.log(JSON.stringify({ modo: 'aplicado', ...result }, null, 2))
    } else {
      console.log(JSON.stringify({ modo: 'simulacion', ...(await inspectLawArchive(zipPath)) }, null, 2))
    }
  } finally { await pool?.end() }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await main()
}
