import { normativaCR } from '../../../shared/normativa-cr.js'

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

export function findNormativeReferences(normalizedQuestion) {
  const law = '(?:ley\\s*(?:(?:n[.°ºo]*|numero)\\s*)?(\\d+)|\\b(codigo de trabajo)\\b)'
  const article = '(?:articulo|art\\.)\\s*(\\d+)\\b'
  const ids = new Set()
  const pairs = [
    ...normalizedQuestion.matchAll(new RegExp(`\\b${law}[,\\s]+(?:el\\s+)?${article}`, 'g')),
  ]
  for (const [, number, code, articleNumber] of pairs) {
    ids.add(`${code ? '2' : number}-${articleNumber}`)
  }
  for (const [, articleNumber, number, code] of normalizedQuestion.matchAll(
    new RegExp(`\\b${article}\\s+(?:de la|del)\\s+${law}`, 'g'),
  )) {
    ids.add(`${code ? '2' : number}-${articleNumber}`)
  }

  if (!ids.size && !new RegExp(`\\b${article}`).test(normalizedQuestion)) {
    for (const [id, pattern] of themes) {
      if (pattern.test(normalizedQuestion)) ids.add(id)
    }
  }

  return normativaCR.filter(entry => ids.has(entry.id)).slice(0, 4)
    .map(({ id, number, article, title, topic, summary }) => ({ id, number, article, title, topic, summary }))
}
