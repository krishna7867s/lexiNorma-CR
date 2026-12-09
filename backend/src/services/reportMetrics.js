import { date, fail } from './agentAccess.js'
import { createAiClient } from './aiClient.js'

const invoicePeriod = "fecha_emision BETWEEN $1::date AND $2::date AND estado_revision = 'confirmada'"
const periodStart = "($1::date::timestamp AT TIME ZONE 'America/Costa_Rica')"
const periodEnd = "(($2::date + 1)::timestamp AT TIME ZONE 'America/Costa_Rica')"

const definitions = {
  facturas_confirmadas: {
    etiqueta: 'Facturas confirmadas', unidad: 'facturas',
    criterio: 'Cuenta las facturas confirmadas cuya fecha de emisión cae dentro del período.',
    sql: `(SELECT count(*)::int FROM public.facturas WHERE ${invoicePeriod})`,
  },
  total_confirmado_crc: {
    etiqueta: 'Total confirmado en colones', unidad: 'CRC',
    criterio: 'Suma los importes de facturas confirmadas emitidas en el período. Usa el total original en CRC o el equivalente registrado para USD. Excluye facturas en USD sin equivalente.',
    sql: `(SELECT COALESCE(sum(CASE WHEN moneda = 'CRC' THEN total ELSE total_crc_equivalente END), 0.00)::text
      FROM public.facturas WHERE ${invoicePeriod})`,
  },
  tickets_recibidos: {
    etiqueta: 'Consultas recibidas', unidad: 'consultas',
    criterio: 'Cuenta los tickets creados dentro del período, según la fecha y hora de Costa Rica.',
    sql: `(SELECT count(*)::int FROM public.tickets_consultas WHERE creado_en >= ${periodStart} AND creado_en < ${periodEnd})`,
  },
  tickets_respondidos: {
    etiqueta: 'Consultas respondidas', unidad: 'consultas',
    criterio: 'Cuenta los tickets cuya respuesta se publicó dentro del período, aunque se hayan creado antes. Usa la fecha y hora de Costa Rica.',
    sql: `(SELECT count(*)::int FROM public.tickets_consultas WHERE respondido_en >= ${periodStart} AND respondido_en < ${periodEnd})`,
  },
}

export function reportParameters(body) {
  const desde = date(body?.desde)
  const hasta = date(body?.hasta)
  if (desde > hasta) fail(400, 'La fecha inicial debe preceder a la final.')
  const requested = body.indicadores === undefined ? Object.keys(definitions) : body.indicadores
  if (!Array.isArray(requested) || !requested.length || requested.length > Object.keys(definitions).length ||
      requested.some(key => typeof key !== 'string' || !Object.hasOwn(definitions, key)) ||
      new Set(requested).size !== requested.length) {
    fail(400, 'Elegí uno o más indicadores válidos sin repetirlos.')
  }
  return { desde, hasta, indicadores: requested }
}

async function calculateReport(db, period) {
  const columns = period.indicadores.map(key => `${definitions[key].sql} AS ${key}`)
  const { rows: [values] } = await db.query(`SELECT ${columns.join(',\n')}`, [period.desde, period.hasta])
  return period.indicadores.map(id => {
    const { etiqueta, unidad, criterio } = definitions[id]
    return { id, etiqueta, unidad, criterio, valor: values[id] }
  })
}

export async function recalculateIndicator(db, period, indicator) {
  if (!Object.hasOwn(definitions, indicator)) fail(404, 'El indicador no está disponible.')
  const parameters = reportParameters({ ...period, indicadores: [indicator] })
  const [result] = await calculateReport(db, parameters)
  return { desde: parameters.desde, hasta: parameters.hasta, indicador: result }
}

export async function report(db, body, aiClient = createAiClient()) {
  const period = reportParameters(body)
  const indicators = await calculateReport(db, period)
  const templates = new Map()
  if (aiClient?.isConfigured()) {
    const ai = await aiClient.generateJson({
      systemPrompt: 'Redactá una oración por indicador sobre el valor del período dado. Devolvé JSON {"frases":[{"indicador":"id exacto","texto":"Se confirmaron [[valor]] facturas."}]}. Cada frase debe incluir [[valor]] una sola vez. No escribás números, fechas, comparaciones, explicaciones causales ni valores en palabras. Describí únicamente el indicador asignado.',
      userPrompt: JSON.stringify({ desde: period.desde, hasta: period.hasta,
        indicadores: indicators.map(({ id, etiqueta, unidad, valor }) => ({ id, etiqueta, unidad, valor })) }),
    })
    const selected = new Set(period.indicadores)
    for (const sentence of Array.isArray(ai?.data?.frases) ? ai.data.frases.slice(0, 8) : []) {
      const text = typeof sentence?.texto === 'string' ? sentence.texto.trim() : ''
      if (selected.has(sentence?.indicador) && text.length <= 220 && text.split('[[valor]]').length === 2 &&
          !/[\p{N}\[\]]/u.test(text.replace('[[valor]]', ''))) {
        templates.set(sentence.indicador, text)
      }
    }
  }

  const observations = indicators.map(({ id, etiqueta, unidad, valor }) => {
    const display = unidad === 'CRC' ? `CRC ${valor}` : String(valor)
    const template = templates.get(id)
    return { indicador: id, texto: template ? template.replace('[[valor]]', display) : `${etiqueta}: ${display}.` }
  })
  return {
    desde: period.desde, hasta: period.hasta, alcance: 'Agregados institucionales',
    ...Object.fromEntries(indicators.map(({ id, valor }) => [id, valor])),
    indicadores: indicators,
    observaciones: observations,
    resumen_ejecutivo: observations.map(item => item.texto).join(' '),
  }
}
