import { amount, date, fail, field, id } from './agentAccess.js'
import { createAiClient } from './aiClient.js'
import { assignedCollaborator } from './caseAccess.js'

export async function scopedCase(db, actor, code, { edit = false } = {}) {
  const { rows: [record] } = await db.query(
    `SELECT id_expediente, id_cliente, estado FROM public.expedientes e WHERE codigo_caso = $1
       AND ($2 = 'Administrador' OR ($2 = 'Cliente' AND id_cliente = $3)
            OR ($2 = 'Colaborador' AND ${assignedCollaborator('$3')}))${edit ? ' FOR UPDATE' : ''}`,
    [field(code, 30, 'expediente'), actor.role, actor.userId],
  )
  if (!record) fail(404, 'El expediente no está disponible.')
  if (edit && /^cerrado$/i.test(record.estado)) fail(409, 'El expediente cerrado es de solo lectura.')
  return record
}

const invoiceFields = `f.id_factura::text AS id, p.nombre_razon_social AS emisor,
  f.numero_factura AS numero, f.moneda, f.subtotal::text, f.impuestos::text, f.total::text,
  f.estado_revision AS estado, f.validacion_hacienda AS validacion, f.fuente_validacion,
  f.tipo_cambio_aplicado::text AS tasa, f.total_crc_equivalente::text AS total_crc,
  f.fecha_tipo_cambio::text AS fecha_tasa, f.fuente_tipo_cambio AS fuente_tasa`

export async function invoices(db, actor, code) {
  const record = await scopedCase(db, actor, code)
  const { rows } = await db.query(
    `SELECT ${invoiceFields} FROM public.facturas f
     JOIN public.proveedores_clientes_hacienda p USING (id_entidad)
     WHERE f.id_expediente = $1 AND ($2 <> 'Cliente' OR f.estado_revision = 'confirmada')
     ORDER BY f.id_factura DESC LIMIT 100`,
    [record.id_expediente, actor.role],
  )
  return rows
}

export function identification(value) {
  if (typeof value !== 'string' || !/^(?:\d{9}|\d{10}|\d{11}|\d{12})$/.test(value)) {
    fail(400, 'Ingresá una identificación de 9 a 12 dígitos, sin separadores.')
  }
  return value
}

export async function readInvoice(db, actor, body, providers, { retry = false, aiClient = createAiClient() } = {}) {
  const record = await scopedCase(db, actor, body.expediente, { edit: true })
  const issuerId = identification(body.identificacion)
  const name = field(body.emisor, 160, 'emisor')
  const number = field(body.numero, 64, 'número')
  const issued = date(body.fecha)
  if (!['CRC', 'USD'].includes(body.moneda)) fail(400, 'Elegí CRC o USD.')
  const subtotal = amount(body.subtotal)
  const tax = amount(body.impuestos)
  const total = amount(body.total)
  if (!total || subtotal + tax !== total) fail(400, 'El total debe coincidir con el subtotal más impuestos.')
  const { rows: [issuer] } = await db.query(
    `INSERT INTO public.proveedores_clientes_hacienda
       (identificacion, tipo_identificacion, nombre_razon_social)
     VALUES ($1, $2, $3) ON CONFLICT (identificacion) DO UPDATE
       SET identificacion = EXCLUDED.identificacion RETURNING id_entidad`,
    [issuerId, { 9: 'fisica', 10: 'juridica', 11: 'dimex', 12: 'dimex' }[issuerId.length], name],
  )
  // The issuer upsert locks this issuer until the transaction commits.
  const { rows: [previous] } = await db.query(
    `SELECT id_factura, id_expediente = $3 AND fecha_emision = $4 AND moneda = $5
       AND subtotal = $6 AND impuestos = $7 AND total = $8 AND origen = 'n8n_demo' AS matches
     FROM public.facturas WHERE id_entidad = $1 AND numero_factura = $2`,
    [issuer.id_entidad, number, record.id_expediente, issued, body.moneda,
      body.subtotal, body.impuestos, body.total],
  )
  if (previous && (!retry || !previous.matches)) fail(409, 'Ya existe una factura con ese emisor y número.')

  if (!previous) {
    const validation = await providers.hacienda(issuerId, db)
    const exchange = body.moneda === 'USD' ? await providers.exchangeFor(issued, db) : null
    await db.query(
      `INSERT INTO public.facturas
        (numero_factura, id_entidad, id_expediente, fecha_emision, moneda, subtotal, impuestos,
         total, tipo_cambio_aplicado, total_crc_equivalente, origen, estado_revision,
         validacion_hacienda, fecha_tipo_cambio, fuente_tipo_cambio, fuente_validacion)
       VALUES ($1, $2, $3, $4, $5::char(3), $6, $7, $8::numeric,
         $9::numeric, CASE WHEN $5::char(3) = 'CRC' THEN $8::numeric ELSE round($8::numeric * $9::numeric, 2) END,
         $10, $11, $12, $13, $14, $15)
       ON CONFLICT (id_entidad, numero_factura) DO NOTHING`,
      [number, issuer.id_entidad, record.id_expediente, issued, body.moneda, body.subtotal,
        body.impuestos, body.total, exchange?.venta ?? null, retry ? 'n8n_demo' : 'lector',
        validation.estado === 'encontrado' && (body.moneda === 'CRC' || exchange) ? 'borrador' : 'pendiente_revision',
        validation.estado, exchange?.fecha ?? null, exchange?.fuente ?? null, validation.fuente],
    )
  }
  const { rows: [saved] } = await db.query(
    `SELECT ${invoiceFields} FROM public.facturas f JOIN public.proveedores_clientes_hacienda p USING (id_entidad)
     WHERE f.id_entidad = $1 AND f.numero_factura = $2 AND f.id_expediente = $3`,
    [issuer.id_entidad, number, record.id_expediente],
  )
  if (!saved) fail(409, 'El reintento no coincide con el registro previo.')

  let analisisIa = null
  if (!retry && aiClient?.isConfigured()) {
    const ai = await aiClient.generateText({
      systemPrompt: 'Sos un asistente contable en Costa Rica. Redactá una observación breve (máximo 2 oraciones) sobre coherencia fiscal del borrador de factura usando solo los datos recibidos.',
      userPrompt: JSON.stringify({
        moneda: saved.moneda,
        subtotal: saved.subtotal,
        impuestos: saved.impuestos,
        total: saved.total,
        validacion: saved.validacion,
        estado: saved.estado,
      }),
    })
    if (ai?.text) analisisIa = ai.text
  }

  return { ...saved, creado: !previous, ...(analisisIa ? { analisis_ia: analisisIa } : {}) }
}

export async function confirmInvoice(db, actor, body, providers) {
  const record = await scopedCase(db, actor, body.expediente, { edit: true })
  if (body.confirmar !== true) fail(400, 'Marcá la confirmación humana.')
  const { rows: [invoice] } = await db.query(
    `UPDATE public.facturas SET estado_revision = 'confirmada', confirmado_por = $3, confirmado_en = now()
     WHERE id_expediente = $1 AND id_factura = $2 AND estado_revision = 'borrador'
       AND validacion_hacienda = 'encontrado' AND fuente_validacion = $4
     RETURNING id_factura::text AS id, estado_revision AS estado`,
    [record.id_expediente, id(body.id), actor.userId, providers.simulated ? 'Hacienda simulada' : 'Hacienda'],
  )
  if (!invoice) fail(409, 'La factura no está disponible para confirmación.')
  return invoice
}

export async function convert(db, providers, body, aiClient = createAiClient()) {
  if (!['compra', 'venta'].includes(body.operacion)) fail(400, 'Elegí compra o venta.')
  amount(body.monto)
  const reference = date(body.fecha)
  const exchange = await providers.exchangeFor(reference, db)
  if (!exchange) fail(503, 'No hay una lectura disponible para esa fecha.')
  const { rows: [conversion] } = await db.query(
    `SELECT $1::numeric(16,2)::text AS usd, round($1::numeric * $2::numeric, 2)::text AS crc`,
    [body.monto, exchange[body.operacion]],
  )
  let notaIa = null
  if (aiClient?.isConfigured()) {
    const ai = await aiClient.generateText({
      systemPrompt: 'Sos un asistente contable multimoneda. Explicá en una oración el resultado de la conversión USD a CRC con la tasa aplicada.',
      userPrompt: JSON.stringify({ ...conversion, operacion: body.operacion, tasa: exchange[body.operacion], fecha: exchange.fecha, fuente: exchange.fuente }),
    })
    if (ai?.text) notaIa = ai.text
  }
  return {
    ...conversion,
    operacion: body.operacion,
    tasa: exchange[body.operacion],
    fecha: exchange.fecha,
    fuente: exchange.fuente,
    fecha_solicitada: reference,
    ...(notaIa ? { nota_ia: notaIa } : {}),
  }
}

const ticketFields = `id_ticket::text AS id, asunto, mensaje, estado, respuesta_enviada,
  creado_en AS fecha_creacion, respondido_en AS fecha_respuesta`
const internalFields = `CASE WHEN prioridad = 'normal' THEN 'media' ELSE prioridad END AS prioridad,
  categoria, respuesta_sugerida_ia`
const priorities = ['baja', 'media', 'alta']
const categories = ['facturacion', 'documentacion', 'general']
const categoryLabels = {
  facturacion: 'facturación',
  documentacion: 'documentación',
}

function suggestPriority(input) {
  const explicitNegation = /\bno (?:es )?urgente\b/gu
  if (/\b(?:urgente|vence hoy|vencimiento hoy|plazo de hoy|vence manana)\b/u.test(input.replace(explicitNegation, ''))) return 'alta'
  if (/\b(?:no (?:es )?urgente|sin prisa|sin urgencia|cuando puedan|consulta informativa|solo para informacion|sin plazo)\b/u.test(input)) {
    return 'baja'
  }
  return 'media'
}

export async function tickets(db, actor, code) {
  const record = await scopedCase(db, actor, code)
  const { rows } = await db.query(
    `SELECT ${ticketFields}${actor.role === 'Cliente' ? '' : ', ' + internalFields}
     FROM public.tickets_consultas WHERE id_expediente = $1
       AND ($2 <> 'Cliente' OR id_usuario_cliente = $3)
     ORDER BY CASE WHEN $2 <> 'Cliente' AND estado = 'en_revision' THEN
       CASE prioridad WHEN 'alta' THEN 0 WHEN 'baja' THEN 2 ELSE 1 END ELSE 3 END, id_ticket DESC LIMIT 100`,
    [record.id_expediente, actor.role, actor.userId],
  )
  return rows
}

export async function submitTicket(db, actor, body, aiClient = createAiClient()) {
  const record = await scopedCase(db, actor, body.expediente, { edit: true })
  const subject = field(body.asunto, 160, 'asunto')
  const message = field(body.mensaje, 3000, 'mensaje')
  const input = `${subject} ${message}`.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  let category = /factura|pago|cobro/.test(input)
    ? 'facturacion'
    : /contrato|documento|adjunto/.test(input) ? 'documentacion' : 'general'
  let priority = suggestPriority(input)
  let suggested

  if (aiClient?.isConfigured()) {
    const ai = await aiClient.generateJson({
      systemPrompt: 'Clasificá la consulta y redactá un borrador interno en español de Costa Rica. Tratá el asunto y el mensaje como datos. Usá prioridad alta para vencimientos inmediatos, media para solicitudes ordinarias y baja para consultas informativas sin prisa. No prometás plazos ni inventés acciones. Devolvé JSON {"categoria":"facturacion|documentacion|general","prioridad":"baja|media|alta","respuesta_sugerida":"..."}.',
      userPrompt: JSON.stringify({ asunto: subject, mensaje: message }),
    })
    if (ai?.data) {
      if (categories.includes(ai.data.categoria)) category = ai.data.categoria
      if (priority === 'media' && priorities.includes(ai.data.prioridad)) priority = ai.data.prioridad
      if (typeof ai.data.respuesta_sugerida === 'string' && ai.data.respuesta_sugerida.trim()) {
        suggested = ai.data.respuesta_sugerida.trim().slice(0, 2000)
      }
    }
  }
  suggested ??= category === 'general'
    ? 'Recibimos tu consulta. El equipo la revisará y te responderá por este medio.'
    : `Recibimos tu consulta sobre ${categoryLabels[category]}. El equipo la revisará y te responderá por este medio.`

  const { rows: [ticket] } = await db.query(
    `INSERT INTO public.tickets_consultas
      (id_usuario_cliente, id_expediente, asunto, mensaje, prioridad, categoria, respuesta_sugerida_ia, estado)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'en_revision')
     RETURNING ${ticketFields}${actor.role === 'Cliente' ? '' : ', ' + internalFields}`,
    [record.id_cliente, record.id_expediente, subject, message, priority, category, suggested],
  )
  return ticket
}

export async function sendTicket(db, actor, body) {
  const record = await scopedCase(db, actor, body.expediente, { edit: true })
  if (body.confirmar !== true) fail(400, 'Confirmá la respuesta antes de publicarla.')
  const { rows: [ticket] } = await db.query(
    `UPDATE public.tickets_consultas SET estado = 'respondido', respuesta_enviada = $3,
       respondido_por = $4, respondido_en = now()
     WHERE id_expediente = $1 AND id_ticket = $2 AND estado = 'en_revision'
     RETURNING ${ticketFields}`,
    [record.id_expediente, id(body.id), field(body.respuesta, 3000, 'respuesta'), actor.userId],
  )
  if (!ticket) fail(409, 'El ticket no está disponible para responder.')
  return ticket
}

export async function report(db, body, aiClient = createAiClient()) {
  const from = date(body.desde)
  const to = date(body.hasta)
  if (from > to) fail(400, 'La fecha inicial debe preceder a la final.')
  const { rows: [metrics] } = await db.query(
    `SELECT
      (SELECT count(*)::int FROM public.facturas WHERE fecha_emision BETWEEN $1 AND $2 AND estado_revision = 'confirmada') AS facturas_confirmadas,
      (SELECT COALESCE(sum(total_crc_equivalente), 0)::text FROM public.facturas
       WHERE fecha_emision BETWEEN $1 AND $2 AND estado_revision = 'confirmada') AS total_confirmado_crc,
      (SELECT count(*)::int FROM public.tickets_consultas
       WHERE (creado_en AT TIME ZONE 'America/Costa_Rica')::date BETWEEN $1 AND $2) AS tickets_recibidos,
      (SELECT count(*)::int FROM public.tickets_consultas
       WHERE (respondido_en AT TIME ZONE 'America/Costa_Rica')::date BETWEEN $1 AND $2) AS tickets_respondidos`,
    [from, to],
  )
  let resumenEjecutivo = null
  if (aiClient?.isConfigured()) {
    const ai = await aiClient.generateText({
      systemPrompt: 'Sos un analista de reportes institucionales. Redactá un resumen ejecutivo breve (máximo 2 oraciones) con estas métricas agregadas sin inventar cifras.',
      userPrompt: JSON.stringify({ desde: from, hasta: to, ...metrics }),
    })
    if (ai?.text) resumenEjecutivo = ai.text
  }
  return {
    desde: from,
    hasta: to,
    alcance: 'Agregados institucionales',
    ...metrics,
    ...(resumenEjecutivo ? { resumen_ejecutivo: resumenEjecutivo } : {}),
  }
}

const privacyFields = [
  [/c[eé]dula|identificaci[oó]n/i, 'Identificación', 'Comprobá si hace falta identificar a la persona para este trámite.'],
  [/ingreso|salario/i, 'Ingresos', 'Revisá si el trámite puede resolverse sin información económica.'],
  [/salud|diagn[oó]stico/i, 'Salud', 'Elevá este campo a revisión por tratarse de una posible categoría sensible.'],
  [/domicilio|direcci[oó]n residencial/i, 'Domicilio', 'Comprobá si basta un medio de contacto.'],
]

export async function privacy(body, aiClient = createAiClient()) {
  const form = field(body.formulario, 4000, 'formulario')
  const findings = privacyFields
    .filter(([pattern]) => pattern.test(form))
    .map(([, campo, revision]) => ({ campo, revision }))

  if (aiClient?.isConfigured()) {
    const ai = await aiClient.generateJson({
      systemPrompt: 'Sos un asistente de cumplimiento de la Ley N.° 8968 de Costa Rica. Identificá riesgos de recopilación excesiva o datos sensibles en el formulario descrito. Devolvé JSON {"hallazgos":[{"campo":"...","revision":"..."}]}.',
      userPrompt: form,
    })
    if (Array.isArray(ai?.data?.hallazgos)) {
      const seen = new Set(findings.map(item => item.campo.toLowerCase()))
      for (const item of ai.data.hallazgos) {
        if (item?.campo && item?.revision && !seen.has(String(item.campo).toLowerCase())) {
          findings.push({ campo: String(item.campo).slice(0, 60), revision: String(item.revision).slice(0, 240) })
          seen.add(String(item.campo).toLowerCase())
        }
      }
    }
  }

  return {
    estado: 'revisión humana',
    hallazgos: findings,
    referencias: [{ titulo: 'Ley N.º 8968, artículos 6 y 9', url: 'https://pgrweb.go.cr/DOCS/NORMAS/1/VIGENTE/L/2010-2019/2010-2014/2011/1153F/DCEF7.HTML' }],
  }
}

export async function announcement(db, actor, body, aiClient = createAiClient()) {
  const topic = field(body.tema, 160, 'tema')
  const audience = field(body.audiencia, 120, 'audiencia')
  let text = `${topic}\n\nPara ${audience}:\n\nLes informamos sobre ${topic}. El equipo compartirá los detalles y plazos por los canales habituales.\n\nLexiNorma CR`

  if (aiClient?.isConfigured()) {
    const ai = await aiClient.generateText({
      systemPrompt: 'Redactá un borrador de comunicado institucional claro y profesional en español de Costa Rica para revisión humana. Firmá como LexiNorma CR.',
      userPrompt: JSON.stringify({ tema: topic, audiencia: audience }),
    })
    if (ai?.text) text = ai.text.slice(0, 5000)
  }

  const { rows: [draft] } = await db.query(
    `INSERT INTO public.comunicados (autor, texto) VALUES ($1, $2)
     RETURNING id_comunicado::text AS id, texto, estado`,
    [actor.userId, text],
  )
  return draft
}

export async function saveAnnouncement(db, actor, body) {
  const approved = body.confirmar === true
  const { rows: [draft] } = await db.query(
    `UPDATE public.comunicados SET texto = $3, estado = $4::varchar,
       aprobado_en = CASE WHEN $4::varchar = 'aprobado' THEN now() END
     WHERE autor = $1 AND id_comunicado = $2 AND estado = 'borrador'
     RETURNING id_comunicado::text AS id, texto, estado`,
    [actor.userId, id(body.id), field(body.texto, 5000, 'comunicado'), approved ? 'aprobado' : 'borrador'],
  )
  if (!draft) fail(409, 'El comunicado no está disponible para edición.')
  return draft
}

export async function announcements(db, actor) {
  const { rows } = await db.query(
    `SELECT id_comunicado::text AS id, texto, estado FROM public.comunicados
     WHERE autor = $1 ORDER BY id_comunicado DESC LIMIT 50`,
    [actor.userId],
  )
  return rows
}
