import { id } from './agentAccess.js'
import { scopedCase } from './agentOperations.js'

const scope = `FROM lexinorma_private.borradores_contradicciones d
  JOIN public.bitacoras_agentes b USING (id_bitacora)
  WHERE d.id_expediente = $1 AND ($2 = 'Administrador' OR b.id_usuario = $3 OR EXISTS (
    SELECT 1 FROM lexinorma_private.tareas_contradicciones t
    WHERE t.id_bitacora = d.id_bitacora AND t.asignado_a = $3
  ))`

export async function saveContradictionDraft(db, actor, caseId, result, citation) {
  const { rows: [draft] } = await db.query(
    `WITH log AS (
       INSERT INTO public.bitacoras_agentes (nombre_agente, id_usuario, rol_ejecutor,
         entrada_resumida, estado_ejecucion, contexto_rag_ids, version_plantilla, semaforo_coherencia)
       VALUES ('contradicciones', $2, $3, 'Comparación de plazos contractuales', 'pendiente', $4::jsonb, 'bloque-4', $5)
       RETURNING id_bitacora
     )
     INSERT INTO lexinorma_private.borradores_contradicciones
       (id_bitacora, id_expediente, id_fragmento, fecha_referencia, resultado)
     SELECT id_bitacora, $1, $6, $7, $8 FROM log RETURNING id_bitacora::text AS folio`,
    [
      caseId, actor.userId, actor.role, JSON.stringify(citation ? [citation.id] : []),
      result.semaforo, citation?.id ?? null, result.fecha, result,
    ],
  )
  return { ...result, ...(citation && { cita: citation }), folio: draft.folio }
}

export async function listContradictionDrafts(db, actor, code) {
  const record = await scopedCase(db, actor, code)
  const { rows } = await db.query(
    `SELECT d.id_bitacora::text AS folio, d.fecha_referencia::text AS fecha, b.semaforo_coherencia AS semaforo
     ${scope} ORDER BY d.id_bitacora DESC LIMIT 20`, [record.id_expediente, actor.role, actor.userId],
  )
  return rows
}

export async function findContradictionDraft(db, actor, code, folio) {
  const record = await scopedCase(db, actor, code)
  const { rows: [draft] } = await db.query(
    `SELECT d.resultado, d.id_fragmento::text AS fragmento, d.id_bitacora::text AS folio
     ${scope} AND d.id_bitacora = $4`, [record.id_expediente, actor.role, actor.userId, id(folio)],
  )
  return draft
}
