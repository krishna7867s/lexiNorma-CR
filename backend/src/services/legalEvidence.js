import { date, field, id, todayCR } from './agentAccess.js'
import { scopedCase } from './agentOperations.js'
import { createAiClient } from './aiClient.js'
import { findNormativeReferences } from './normativeReferences.js'
import { assignedCollaborator } from './caseAccess.js'
import { historicalContractStates } from './contractValidity.js'

const authorizedDocuments = `e.codigo_caso = $1
    AND ($2 = 'Administrador' OR ($2 = 'Colaborador' AND ${assignedCollaborator('$3')})
      OR ($2 = 'Cliente' AND e.id_cliente = $3 AND d.nivel_acceso = 'cliente'))
    AND d.estado_indexacion = 'indexado'
    AND d.estado_vigencia IN ${historicalContractStates}`

const eligible = `WITH permitted AS MATERIALIZED (
  SELECT f.id_fragmento, f.numero_seccion, f.contenido_texto, f.pagina_pdf,
    d.titulo, d.categoria, d.version, d.fecha_vigencia_inicio, d.fecha_vigencia_fin
  FROM public.fragmentos_rag f
  JOIN public.documentos d USING (id_documento)
  JOIN public.expedientes e USING (id_expediente)
  WHERE ${authorizedDocuments}
    AND d.fecha_vigencia_inicio <= $4::date
    AND (d.fecha_vigencia_fin IS NULL OR d.fecha_vigencia_fin >= $4::date)
)`

const citationFields = `id_fragmento::text AS id, numero_seccion AS clausula, contenido_texto AS texto, pagina_pdf AS pagina,
  titulo AS documento, version, fecha_vigencia_inicio::text AS desde, fecha_vigencia_fin::text AS hasta`

const normalize = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const questionPattern = /^¿?\s*cuantos dias de preaviso (?:exige|requiere|pide) el contrato(?: vigente)?\s*\??$/
const sourcePattern = /^clausula 4\. para terminar el contrato, se exige un preaviso de ([1-9]\d{0,2}) dias\.$/
const missing = 'Falta comprobar una cláusula autorizada y vigente que establezca un plazo de preaviso inequívoco.'

async function retrieve(db, actor, code, at) {
  const { rows } = await db.query(
    `${eligible}
     SELECT ${citationFields} FROM permitted
     WHERE numero_seccion = '4'
       AND to_tsvector('spanish', contenido_texto) @@ plainto_tsquery('spanish', 'preaviso')
     ORDER BY ts_rank(to_tsvector('spanish', contenido_texto), plainto_tsquery('spanish', 'preaviso')) DESC,
       id_fragmento LIMIT 2`,
    [code, actor.role, actor.userId, at],
  )
  if (rows.length !== 1) return null
  const citation = rows[0]
  const match = normalize(citation.texto).replace(/\s+/g, ' ').match(sourcePattern)
  return match ? { citation, days: Number(match[1]) } : null
}

async function retrieveGeneralFragments(db, actor, code, at, queryText) {
  const { rows } = await db.query(
    `${eligible}
     SELECT ${citationFields},
       ts_rank(to_tsvector('spanish', contenido_texto), plainto_tsquery('spanish', $5)) AS rank
     FROM permitted
     WHERE to_tsvector('spanish', contenido_texto) @@ plainto_tsquery('spanish', $5)
     ORDER BY rank DESC, id_fragmento
     LIMIT 4`,
    [code, actor.role, actor.userId, at, queryText],
  )
  if (rows.length) return rows

  const tokens = normalize(queryText)
    .split(/[^a-z0-9]+/)
    .filter(token => token.length >= 4)
    .slice(0, 4)
  if (!tokens.length) return []

  const all = await db.query(
    `${eligible} SELECT ${citationFields} FROM permitted ORDER BY id_fragmento LIMIT 20`,
    [code, actor.role, actor.userId, at],
  )
  return all.rows
    .filter(row => tokens.some(token => normalize(`${row.titulo} ${row.texto}`).includes(token)))
    .slice(0, 4)
}

export async function openCitation(db, actor, code, at, fragmentId) {
  await scopedCase(db, actor, code)
  const { rows: [citation] } = await db.query(
    `${eligible} SELECT ${citationFields}, categoria FROM permitted WHERE id_fragmento = $5`,
    [code, actor.role, actor.userId, date(at), id(fragmentId)],
  )
  return citation
}

export async function compareCitationValidity(db, actor, code, at, fragmentId) {
  const referenceDate = date(at)
  const fragment = id(fragmentId)
  const today = todayCR()
  await scopedCase(db, actor, code)
  const { rows: [result] } = await db.query(
    `WITH source AS (
       SELECT d.id_documento, d.id_expediente, d.titulo, d.categoria, d.nivel_acceso,
         d.estado_vigencia, d.fecha_vigencia_inicio, d.fecha_vigencia_fin, f.numero_seccion
       FROM public.fragmentos_rag f
       JOIN public.documentos d USING (id_documento)
       JOIN public.expedientes e USING (id_expediente)
       WHERE ${authorizedDocuments}
         AND d.categoria = 'contrato' AND f.id_fragmento = $5
         AND d.fecha_vigencia_inicio <= $4::date
         AND (d.fecha_vigencia_fin IS NULL OR d.fecha_vigencia_fin >= $4::date)
     ), current_docs AS (
       SELECT d.id_documento, d.titulo, d.version, d.fecha_vigencia_inicio, d.fecha_vigencia_fin,
         s.numero_seccion
       FROM source s JOIN public.documentos d
         ON d.id_expediente = s.id_expediente AND d.titulo = s.titulo
         AND d.categoria = s.categoria AND d.nivel_acceso = s.nivel_acceso
       JOIN public.expedientes e ON e.id_expediente = d.id_expediente
       WHERE ${authorizedDocuments}
         AND d.fecha_vigencia_inicio <= $6::date
         AND (d.fecha_vigencia_fin IS NULL OR d.fecha_vigencia_fin >= $6::date)
       LIMIT 2
     ), current_fragments AS (
       SELECT f.id_fragmento::text AS id, f.numero_seccion AS clausula
       FROM current_docs d JOIN public.fragmentos_rag f
         ON f.id_documento = d.id_documento AND f.numero_seccion = d.numero_seccion
       LIMIT 2
     )
     SELECT CASE WHEN s.fecha_vigencia_inicio > $6::date THEN 'futura'
            WHEN s.fecha_vigencia_fin IS NULL OR s.fecha_vigencia_fin >= $6::date THEN 'vigente'
            WHEN s.estado_vigencia = 'derogada' THEN 'derogada'
            WHEN s.estado_vigencia = 'sustituida' THEN 'sustituida'
            ELSE 'vencida' END AS estado,
       (SELECT count(*)::integer FROM current_docs) AS total,
       (SELECT jsonb_build_object('documento', d.titulo, 'version', d.version,
                   'desde', d.fecha_vigencia_inicio::text, 'hasta', d.fecha_vigencia_fin::text)
         FROM current_docs d LIMIT 1) AS documento,
       (SELECT CASE WHEN count(*) = 1 THEN jsonb_agg(f)->0 END FROM current_fragments f) AS cita
     FROM source s`,
    [code, actor.role, actor.userId, referenceDate, fragment, today],
  )
  if (!result) return
  return {
    fecha: today,
    estado: result.estado,
    solape: result.total > 1,
    documentoVigente: result.total === 1 ? result.documento : null,
    citaVigente: result.total === 1 ? result.cita : null,
  }
}

export async function legalOperation(db, actor, code, body, detector, aiClient = createAiClient()) {
  await scopedCase(db, actor, code)
  const at = date(body.fecha)
  const input = field(detector ? body.adenda : body.pregunta, detector ? 4000 : 500,
    detector ? 'adenda' : 'pregunta')
  const normalized = normalize(input)
  const references = detector ? [] : findNormativeReferences(normalized)
  const supported = detector || questionPattern.test(normalized) ||
    (references.length > 0 && normalized.split('?').some(part => questionPattern.test(part.trim())))
  const evidence = supported ? await retrieve(db, actor, code, at) : null

  const response = {
    fecha: at,
    estado: 'evidencia_insuficiente',
    mensaje: supported
      ? missing
      : 'Falta comprobar una cláusula autorizada que responda a esta pregunta. La demo recupera el plazo de preaviso para terminar el contrato.',
  }

  if (evidence && !detector) {
    Object.assign(response, {
      estado: 'respuesta_con_cita',
      dias: evidence.days,
      mensaje: `El contrato vigente en la fecha de referencia exige ${evidence.days} días de preaviso.`,
      cita: evidence.citation,
    })
  } else if (!supported && references.length) {
    response.estado = 'referencia_normativa'
    response.mensaje = 'Encontré estas referencias en la biblioteca de normativa costarricense.'
  } else if (!detector && !supported && aiClient?.isConfigured()) {
    const fragments = await retrieveGeneralFragments(db, actor, code, at, input)
    if (fragments.length) {
      const ai = await aiClient.generateJson({
        systemPrompt: 'Sos un asistente jurídico costarricense. Respondé SOLO usando los fragmentos autorizados suministrados. Si no alcanzan para responder con certeza, devolvé {"suficiente":false,"mensaje":"Falta comprobar..."}. Si alcanzan, devolvé {"suficiente":true,"citaId":"<id>","mensaje":"<respuesta breve>"}.',
        userPrompt: JSON.stringify({ fecha: at, pregunta: input, fragmentos: fragments }),
      })
      const cited = ai?.data?.suficiente && fragments.find(item => item.id === String(ai.data.citaId))
      if (cited && typeof ai.data.mensaje === 'string' && ai.data.mensaje.trim()) {
        Object.assign(response, {
          estado: 'respuesta_con_cita',
          mensaje: ai.data.mensaje.trim(),
          cita: cited,
          modelo_ia: `${ai.provider}:${ai.model}`,
        })
      }
    }
  }

  if (evidence && detector) {
    const matches = [...normalized.matchAll(/(?:preaviso de ([1-9]\d{0,2}) dias|([1-9]\d{0,2}) dias de preaviso)\b/g)]
    const ambiguous = /\b(?:no|salvo|excepto|habiles|minimo|maximo)\b/.test(normalized) ||
      (normalized.match(/\d+/g)?.length ?? 0) !== 1
    if (matches.length === 1 && !ambiguous) {
      const proposed = Number(matches[0][1] ?? matches[0][2])
      const conflict = proposed !== evidence.days
      Object.assign(response, {
        estado: 'pendiente_revision',
        semaforo: conflict ? 'rojo' : 'verde',
        pasaje_adenda: input,
        dias: evidence.days,
        mensaje: conflict ? 'El plazo propuesto contradice la cláusula vigente.' : 'Los plazos coinciden en los pasajes revisados.',
        sugerencia: conflict ? `Para terminar el contrato, se exige un preaviso de ${evidence.days} días.` : null,
      })
    } else if (aiClient?.isConfigured()) {
      const ai = await aiClient.generateJson({
        systemPrompt: 'Compará el borrador de adenda contra la cláusula vigente. Devolvé JSON {"semaforo":"rojo|verde|amarillo","mensaje":"...","sugerencia":"...|null"}.',
        userPrompt: JSON.stringify({ adenda: input, clausula: evidence.citation }),
      })
      if (ai?.data && ['rojo', 'verde', 'amarillo'].includes(ai.data.semaforo)) {
        Object.assign(response, {
          estado: 'pendiente_revision',
          semaforo: ai.data.semaforo,
          pasaje_adenda: input,
          mensaje: String(ai.data.mensaje || 'Comparación asistida pendiente de revisión humana.'),
          sugerencia: ai.data.sugerencia ? String(ai.data.sugerencia) : null,
          modelo_ia: `${ai.provider}:${ai.model}`,
        })
      } else {
        response.mensaje = 'Falta comprobar qué plazo único propone la adenda y si prevé excepciones o condiciones.'
        response.semaforo = 'amarillo'
      }
    } else {
      response.mensaje = 'Falta comprobar qué plazo único propone la adenda y si prevé excepciones o condiciones.'
      response.semaforo = 'amarillo'
    }
  } else if (detector && !evidence && aiClient?.isConfigured()) {
    const fragments = await retrieveGeneralFragments(db, actor, code, at, input)
    if (fragments.length) {
      const ai = await aiClient.generateJson({
        systemPrompt: 'Compará la adenda propuesta contra los fragmentos del contrato vigente. Devolvé JSON {"semaforo":"rojo|verde|amarillo","citaId":"<id>","mensaje":"...","sugerencia":"...|null"}.',
        userPrompt: JSON.stringify({ fecha: at, adenda: input, fragmentos: fragments }),
      })
      const cited = ai?.data && fragments.find(item => item.id === String(ai.data.citaId))
      if (cited && ['rojo', 'verde', 'amarillo'].includes(ai.data.semaforo)) {
        Object.assign(response, {
          estado: 'pendiente_revision',
          semaforo: ai.data.semaforo,
          pasaje_adenda: input,
          cita: cited,
          mensaje: String(ai.data.mensaje || 'Comparación asistida pendiente de revisión humana.'),
          sugerencia: ai.data.sugerencia ? String(ai.data.sugerencia) : null,
          modelo_ia: `${ai.provider}:${ai.model}`,
        })
      }
    }
  }

  if (detector && !response.semaforo) response.semaforo = 'amarillo'
  if (evidence && !response.cita) response.cita = evidence.citation

  if (references.length) response.referencias_normativas = references

  const citedId = response.cita?.id ? [response.cita.id] : []
  const templateVersion = response.modelo_ia ? 'ia-v1' : 'bloque-4'

  const { rows: [entry] } = await db.query(
    `INSERT INTO public.bitacoras_agentes
       (nombre_agente, id_usuario, rol_ejecutor, entrada_resumida, estado_ejecucion,
        contexto_rag_ids, version_plantilla, semaforo_coherencia)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8)
     RETURNING id_bitacora::text AS folio`,
    [
      detector ? 'contradicciones' : 'asistente_juridico',
      actor.userId,
      actor.role,
      detector ? 'Comparación de plazo de preaviso' : 'Consulta contractual por vigencia',
      ['respuesta_con_cita', 'referencia_normativa'].includes(response.estado) ? 'completada' : 'pendiente',
      JSON.stringify(citedId),
      templateVersion,
      response.semaforo ?? null,
    ],
  )
  return { ...response, folio: entry.folio }
}
