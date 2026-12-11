import { date, fail, id, todayCR, transaction } from './agentAccess.js'
import { scopedCase } from './agentOperations.js'

const list = `
  SELECT t.id_bitacora::text AS folio, t.vence_el::text AS vence,
    t.cerrado_en IS NOT NULL AS cerrada, u.nombre_completo AS responsable,
    ($2 = 'Administrador' OR t.asignado_a = $3) AND lower(e.estado) <> 'cerrado' AS puede_cerrar,
    ($2 = 'Administrador' OR t.asignado_a = $3 OR t.creado_por = $3 OR b.id_usuario = $3) AS puede_abrir,
    t.recordatorio_en IS NOT NULL AND ($2 = 'Administrador' OR t.asignado_a = $3) AS recordatorio,
    d.fecha_referencia::text AS fecha
  FROM lexinorma_private.tareas_contradicciones t
  JOIN lexinorma_private.borradores_contradicciones d USING (id_bitacora)
  JOIN public.bitacoras_agentes b ON b.id_bitacora = d.id_bitacora
  JOIN public.expedientes e ON e.id_expediente = d.id_expediente
  JOIN public.usuarios u ON u.id_usuario = t.asignado_a
  WHERE d.id_expediente = $1`

export async function listContradictionTasks(db, actor, code) {
  const current = await scopedCase(db, actor, code)
  const { rows } = await db.query(list + ' ORDER BY t.cerrado_en NULLS FIRST, t.vence_el, t.id_bitacora DESC LIMIT 50',
    [current.id_expediente, actor.role, actor.userId])
  return rows
}

export async function assignContradictionTask(pool, actor, code, folio, body) {
  const due = date(body.vence)
  if (due < todayCR()) fail(400, 'La fecha límite no puede estar en el pasado.')
  return transaction(pool, async db => {
    const current = await scopedCase(db, actor, code, { edit: true })
    const { rows: [draft] } = await db.query(`
      SELECT e.id_abogado_responsable AS responsable
      FROM lexinorma_private.borradores_contradicciones d
      JOIN public.bitacoras_agentes b USING (id_bitacora)
      JOIN public.expedientes e USING (id_expediente)
      WHERE d.id_expediente = $1 AND d.id_bitacora = $2
        AND ($3 = 'Administrador' OR b.id_usuario = $4)`,
    [current.id_expediente, id(folio), actor.role, actor.userId])
    if (!draft) fail(404, 'El hallazgo no está disponible.')
    const { rows: [task] } = await db.query(`
      INSERT INTO lexinorma_private.tareas_contradicciones
        (id_bitacora, asignado_a, creado_por, vence_el)
      SELECT $1, u.id_usuario, $3, $4
      FROM public.usuarios u
      WHERE u.id_usuario = $2 AND u.estado = 'activo'
      ON CONFLICT (id_bitacora) DO NOTHING
      RETURNING id_bitacora`, [folio, draft.responsable, actor.userId, due])
    if (!task) fail(409, 'El hallazgo ya tiene una tarea o el expediente no tiene un responsable activo.')
  })
}

export async function closeContradictionTask(pool, actor, code, folio) {
  return transaction(pool, async db => {
    const current = await scopedCase(db, actor, code, { edit: true })
    const { rowCount } = await db.query(`
      UPDATE lexinorma_private.tareas_contradicciones t
      SET cerrado_en = now(), cerrado_por = $4
      FROM lexinorma_private.borradores_contradicciones d
      WHERE t.id_bitacora = d.id_bitacora AND d.id_expediente = $1 AND t.id_bitacora = $2
        AND ($3 = 'Administrador' OR t.asignado_a = $4) AND t.cerrado_en IS NULL`,
    [current.id_expediente, id(folio), actor.role, actor.userId])
    if (!rowCount) fail(404, 'La tarea pendiente no está disponible.')
  })
}
