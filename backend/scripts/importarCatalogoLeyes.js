// Importa el catálogo normativo de SINALEVI (LawCodex, formato Markdown) a PostgreSQL.
// Uso:
//   node scripts/importarCatalogoLeyes.js <ruta-al-zip> [--aplicar]
// Sin --aplicar solo lee y valida el archivo; no escribe en la base de datos.
import { realpath } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import yauzl from 'yauzl'
import { createDatabasePool } from '../src/config/database.js'

const estados = new Map([
  ['in_force', 'vigente'], ['vigente', 'vigente'],
  ['repealed', 'derogada'], ['derogada', 'derogada'], ['derogado', 'derogada'],
])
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
  const estado = estados.get(meta.status) ?? 'sin_confirmar'
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(meta.date ?? '') ? meta.date : null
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
    articles: splitArticles(body),
  }
}

function openZip(zipPath) {
  return new Promise((done, fail) => yauzl.open(zipPath, { lazyEntries: true }, (error, file) =>
    error ? fail(error) : done(file)))
}

// Recorre el ZIP entrada por entrada y entrega solo los archivos de leyes (leyes/<año>/*.md).
async function* markdownEntries(zipPath) {
  const zip = await openZip(zipPath)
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
      const stream = await new Promise((done, fail) => zip.openReadStream(entry, (error, value) =>
        error ? fail(error) : done(value)))
      const chunks = []
      for await (const chunk of stream) chunks.push(chunk)
      yield { path: entry.fileName, markdown: Buffer.concat(chunks).toString('utf8') }
    }
  } finally {
    zip.close()
  }
}

async function insertLaw(db, { law, articles }) {
  await db.query(`INSERT INTO public.catalogo_leyes (scij_id, identificador, titulo, tipo, fecha_norma, estado,
      version, fuente_url, fecha_extraccion, ruta_origen)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
    ON CONFLICT (scij_id) DO UPDATE SET identificador = EXCLUDED.identificador, titulo = EXCLUDED.titulo,
      tipo = EXCLUDED.tipo, fecha_norma = EXCLUDED.fecha_norma, estado = EXCLUDED.estado,
      version = EXCLUDED.version, fuente_url = EXCLUDED.fuente_url,
      fecha_extraccion = EXCLUDED.fecha_extraccion, ruta_origen = EXCLUDED.ruta_origen`,
  [law.scij_id, law.identificador, law.titulo, law.tipo, law.fecha_norma, law.estado,
    law.version, law.fuente_url, law.fecha_extraccion, law.ruta_origen])
  await db.query('DELETE FROM public.catalogo_articulos WHERE scij_id = $1', [law.scij_id])
  if (articles.length) {
    await db.query(`INSERT INTO public.catalogo_articulos (scij_id, orden, etiqueta, texto)
      SELECT $1, * FROM unnest($2::int[], $3::text[], $4::text[])`,
    [law.scij_id, articles.map(a => a.orden), articles.map(a => a.etiqueta), articles.map(a => a.texto)])
  }
}

async function main() {
  const [zipArg, flag] = process.argv.slice(2)
  if (!zipArg) throw new Error('Indicá la ruta al ZIP de LawCodex.')
  const zipPath = await realpath(resolve(zipArg))
  const apply = flag === '--aplicar'
  const fechaExtraccion = new Date().toISOString().slice(0, 10)
  const counts = { leyes: 0, articulos: 0, vigente: 0, derogada: 0, sin_confirmar: 0, errores: 0 }
  const pool = apply ? createDatabasePool() : null
  try {
    for await (const { path, markdown } of markdownEntries(zipPath)) {
      let parsed
      try {
        parsed = toLaw(path, markdown, fechaExtraccion)
      } catch (error) {
        counts.errores += 1
        if (counts.errores <= 5) console.error(error.message)
        continue
      }
      counts.leyes += 1
      counts.articulos += parsed.articles.length
      counts[parsed.law.estado] += 1
      if (apply) {
        const db = await pool.connect()
        try {
          await db.query('BEGIN')
          await insertLaw(db, parsed)
          await db.query('COMMIT')
        } catch (error) {
          await db.query('ROLLBACK')
          throw error
        } finally {
          db.release()
        }
      }
    }
  } finally {
    await pool?.end()
  }
  console.log(JSON.stringify({ modo: apply ? 'aplicado' : 'simulacion', ...counts }, null, 2))
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await main()
}
