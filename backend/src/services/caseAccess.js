import { fail } from './agentAccess.js'

export function assignedCollaborator(userIdSql) {
  return `(e.id_abogado_responsable = ${userIdSql}
    OR EXISTS (
      SELECT 1 FROM lexinorma_private.expediente_colaboradores ec
      WHERE ec.id_expediente = e.id_expediente AND ec.id_usuario = ${userIdSql}
    ))`
}

export async function lockEditableContractCase(db, actor, code) {
  const { rows: [record] } = await db.query(
    `SELECT id_expediente, estado FROM public.expedientes e
     WHERE codigo_caso = $1 AND ($3 = 'Administrador' OR ${assignedCollaborator('$2')}) FOR UPDATE`,
    [code, actor.userId, actor.role],
  )
  if (!record) fail(404, 'El expediente no está disponible.')
  if (record.estado.toLowerCase() === 'cerrado') fail(409, 'El expediente cerrado es de solo lectura.')
  return record.id_expediente
}
