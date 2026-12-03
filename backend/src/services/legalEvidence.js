import { date, field, id } from './agentAccess.js'
import { scopedCase } from './agentOperations.js'

const eligible = `WITH permitted AS MATERIALIZED (
  SELECT f.id_fragmento, f.numero_seccion, f.contenido_texto,
    d.titulo, d.version, d.fecha_vigencia_inicio, d.fecha_vigencia_fin
  FROM public.fragmentos_rag f
  JOIN public.documentos d USING (id_documento)
  JOIN public.expedientes e USING (id_expediente)
  WHERE e.codigo_caso = $1
    AND ($2 = 'Administrador' OR ($2 = 'Colaborador' AND e.id_abogado_responsable = $3)
      OR ($2 = 'Cliente' AND e.id_cliente = $3 AND d.nivel_acceso = 'cliente'))
    AND d.estado_indexacion = 'indexado'
    AND d.estado_vigencia IN ('vigente', 'historico')
    AND d.fecha_vigencia_inicio <= $4::date
    AND (d.fecha_vigencia_fin IS NULL OR d.fecha_vigencia_fin >= $4::date)
)`

const citationFields = `id_fragmento::text AS id, numero_seccion AS clausula, contenido_texto AS texto,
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
       id_fragmento LIMIT 2`, [code, actor.role, actor.userId, at],
  )
  if (rows.length !== 1) return null
  const citation = rows[0]
  const match = normalize(citation.texto).match(sourcePattern)
  return match ? { citation, days: Number(match[1]) } : null
}

export async function openCitation(db, actor, code, at, fragmentId) {
  await scopedCase(db, actor, code)
  const { rows: [citation] } = await db.query(
    `${eligible} SELECT ${citationFields} FROM permitted WHERE id_fragmento = $5`,
    [code, actor.role, actor.userId, date(at), id(fragmentId)],
  )
  return citation
}

export async function legalOperation(db, actor, code, body, detector) {
  await scopedCase(db, actor, code)
  const at = date(body.fecha)
  const input = field(detector ? body.adenda : body.pregunta, detector ? 4000 : 500,
    detector ? 'adenda' : 'pregunta')
  const normalized = normalize(input)
  const supported = detector || questionPattern.test(normalized)
  const evidence = supported ? await retrieve(db, actor, code, at) : null
  const response = { fecha: at, estado: 'evidencia_insuficiente', mensaje: supported
    ? missing : 'Falta comprobar una cláusula autorizada que responda a esta pregunta. La demo recupera el plazo de preaviso para terminar el contrato.' }
  if (evidence && !detector) {
    Object.assign(response, { estado: 'respuesta_con_cita', dias: evidence.days,
      mensaje: `El contrato vigente en la fecha de referencia exige ${evidence.days} días de preaviso.` })
  }
  if (evidence && detector) {
    const matches = [...normalized.matchAll(/(?:preaviso de ([1-9]\d{0,2}) dias|([1-9]\d{0,2}) dias de preaviso)\b/g)]
    const ambiguous = /\b(?:no|salvo|excepto|habiles|minimo|maximo)\b/.test(normalized) ||
      (normalized.match(/\d+/g)?.length ?? 0) !== 1
    if (matches.length === 1 && !ambiguous) {
      const proposed = Number(matches[0][1] ?? matches[0][2])
      const conflict = proposed !== evidence.days
      Object.assign(response, {
        estado: 'pendiente_revision', semaforo: conflict ? 'rojo' : 'verde',
        pasaje_adenda: input, dias: evidence.days,
        mensaje: conflict ? 'El plazo propuesto contradice la cláusula vigente.' : 'Los plazos coinciden en los pasajes revisados.',
        sugerencia: conflict ? `Para terminar el contrato, se exige un preaviso de ${evidence.days} días.` : null,
      })
    } else {
      response.mensaje = 'Falta comprobar qué plazo único propone la adenda y si prevé excepciones o condiciones.'
      response.semaforo = 'amarillo'
    }
  }
  if (detector && !evidence) response.semaforo = 'amarillo'
  if (evidence) response.cita = evidence.citation

  const { rows: [entry] } = await db.query(
    `INSERT INTO public.bitacoras_agentes
       (nombre_agente, id_usuario, rol_ejecutor, entrada_resumida, estado_ejecucion,
        contexto_rag_ids, version_plantilla, semaforo_coherencia)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, 'bloque-4', $7)
     RETURNING id_bitacora::text AS folio`,
    [detector ? 'contradicciones' : 'asistente_juridico', actor.userId, actor.role,
      detector ? 'Comparación de plazo de preaviso' : 'Consulta contractual por vigencia',
      response.estado === 'respuesta_con_cita' ? 'completada' : 'pendiente',
      JSON.stringify(evidence ? [evidence.citation.id] : []), response.semaforo ?? null],
  )
  return { ...response, folio: entry.folio }
}
