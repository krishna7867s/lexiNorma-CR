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
