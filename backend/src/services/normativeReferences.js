import { todayCR } from './agentAccess.js'

const themes = [
  ['4179-3', /\b(?:voto|voz) de (?:los )?asociados\b/],
  ['4179-44', /\b(?:cuorum|quorum)\b/],
  ['4179-45', /\bconvocatoria (?:a|de) (?:la )?asamblea\b/],
  ['4179-60', /\bretiro voluntario\b/],
  ['2-18', /\bcontrato individual de trabajo\b/],
  ['2-26', /\bcontrato (?:laboral |de trabajo )?a plazo fijo\b/],
  ['2-28', /\bpreaviso laboral\b/],
  ['8968-5', /\bconsentimiento informado\b/],
  ['8968-1', /\bproteccion de datos personales\b/],
]

export function hasExplicitNormativeArticle(question) {
  const law = '(?:ley[^0-9]{0,15}\\d+|\\bcodigo de trabajo\\b)'
  const article = '(?:articulo|art\\.)\\s*\\d+\\b'
  return new RegExp(`\\b${law}[,\\s]+(?:el\\s+)?${article}`).test(question) ||
    new RegExp(`\\b${article}\\s+(?:de la|del)\\s+${law}`).test(question)
}

export async function findNormativeReferences(db, normalizedQuestion) {
  const law = '(?:ley[^0-9]{0,15}(\\d+)|\\b(codigo de trabajo)\\b)'
  const article = '(?:articulo|art\\.)\\s*(\\d+)\\b'
  const requested = new Map()
  const pairs = [
    ...normalizedQuestion.matchAll(new RegExp(`\\b${law}[,\\s]+(?:el\\s+)?${article}`, 'g')),
  ]
  for (const [, number, code, articleNumber] of pairs) {
    const key = `${code ? '2' : number}-${articleNumber}`
    requested.set(key, { number: code ? '2' : number, article: articleNumber })
  }
  for (const [, articleNumber, number, code] of normalizedQuestion.matchAll(
    new RegExp(`\\b${article}\\s+(?:de la|del)\\s+${law}`, 'g'),
  )) {
    const key = `${code ? '2' : number}-${articleNumber}`
    requested.set(key, { number: code ? '2' : number, article: articleNumber })
  }

  if (!requested.size && !new RegExp(`\\b${article}`).test(normalizedQuestion)) {
    for (const [id, pattern] of themes) {
      if (!pattern.test(normalizedQuestion)) continue
      const [number, articleNumber] = id.split('-')
      requested.set(id, { number, article: articleNumber })
    }
  }

  if (!requested.size) return []
  const refs = [...requested.values()].slice(0, 4)
  const { rows } = await db.query(
    `WITH requested AS (
       SELECT * FROM unnest($1::text[], $2::text[]) AS r(numero, articulo)
     ), matches AS (
       SELECT r.numero, r.articulo, l.scij_id, l.identificador, l.titulo, l.estado,
         l.version, l.fuente_url, l.fecha_extraccion, a.etiqueta, a.texto,
         row_number() OVER (PARTITION BY r.numero, r.articulo
           ORDER BY (l.estado = 'vigente') DESC, l.fecha_extraccion DESC, l.scij_id DESC) AS prioridad
       FROM requested r
       JOIN public.catalogo_leyes l
         ON regexp_replace(l.identificador, '\\D', '', 'g') = r.numero
         OR (r.numero = '2' AND lower(l.titulo) LIKE '%c_digo de trabajo%')
       JOIN public.catalogo_articulos a ON a.scij_id = l.scij_id
         AND lower(a.etiqueta) ~ ('^art.culo[[:space:]]+' || r.articulo || '([^0-9]|$)')
     )
     SELECT numero || '-' || articulo AS id, scij_id::text AS catalog_id, numero AS number, articulo AS article,
       titulo AS title, etiqueta AS topic, texto AS quote, estado AS status,
       version, fuente_url AS source, fecha_extraccion::text AS "checkedAt",
       true AS catalogo
     FROM matches WHERE prioridad = 1
     ORDER BY numero, articulo`,
    [refs.map(ref => ref.number), refs.map(ref => ref.article)],
  )
  return rows
}

const commonQueryWords = new Set([
  'ayuda', 'como', 'cual', 'cuales', 'cuando', 'cuanto', 'cuantos', 'debe', 'deben', 'deberia', 'dice',
  'donde', 'explica', 'existen', 'existe', 'legal', 'legales', 'ley', 'leyes', 'norma', 'normas',
  'normativa', 'obligacion', 'obligaciones', 'para', 'podria', 'puede', 'puedo', 'que', 'requisitos',
  'segun', 'sobre', 'tiene', 'tienen', 'una', 'un',
])

export async function retrieveNormativeFragments(db, question) {
  const query = question.trim().slice(0, 2000)
  if (!query) return []
  const terms = [...new Set(query.match(/\p{L}{3,}/gu) ?? [])]
    .filter(term => !commonQueryWords.has(term.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()))
    .slice(0, 12)
  if (!terms.length) return []
  const strictQuery = terms.join(' ')
  const select = `SELECT 'norma:' || l.scij_id::text || ':' || a.orden::text AS id,
      l.scij_id::text AS catalog_id, regexp_replace(l.identificador, '\\D', '', 'g') AS numero_ley,
      l.titulo AS documento, a.etiqueta AS clausula,
      COALESCE(l.version, 'SCIJ ' || l.scij_id::text) AS version,
      left(a.texto, 6000) AS texto, char_length(a.texto) > 6000 AS contenido_recortado,
      'normativa' AS origen, l.estado AS estado_normativo,
      l.fuente_url, l.fecha_extraccion::text AS fecha_extraccion,
      ts_rank(a.busqueda, $1) AS rank
    FROM public.catalogo_leyes l
    JOIN public.catalogo_articulos a USING (scij_id)
    WHERE l.estado = 'vigente' AND a.busqueda @@ $1
    ORDER BY rank DESC, l.fecha_extraccion DESC, l.scij_id, a.orden
    LIMIT 4`
  const strict = await db.query(
    `WITH search AS (SELECT websearch_to_tsquery('spanish', $1) AS terms)
     ${select.replaceAll('$1', 'search.terms').replace('FROM public.catalogo_leyes l', 'FROM public.catalogo_leyes l CROSS JOIN search')}`,
    [strictQuery],
  )
  if (strict.rows.length) return strict.rows

  const fallback = await db.query(
    `WITH search AS (SELECT websearch_to_tsquery('spanish', $1) AS terms)
     ${select.replaceAll('$1', 'search.terms').replace('FROM public.catalogo_leyes l', 'FROM public.catalogo_leyes l CROSS JOIN search')}`,
    [terms.map(term => `"${term.replaceAll('"', '')}"`).join(' OR ')],
  )
  return fallback.rows
}
export function normativeFragmentIsFresh(fragment, today = todayCR(), maxAgeDays = Number(process.env.LAW_CATALOG_MAX_AGE_DAYS ?? 45)) {
  const extracted = fragment?.fecha_extraccion
  if (!/^\d{4}-\d{2}-\d{2}$/.test(extracted ?? '') || !Number.isInteger(maxAgeDays) || maxAgeDays < 1 || maxAgeDays > 365) return false
  const age = Math.floor((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${extracted}T00:00:00Z`)) / 86_400_000)
  return age >= 0 && age <= maxAgeDays
}
