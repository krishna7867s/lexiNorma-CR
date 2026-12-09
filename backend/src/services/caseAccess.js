export function assignedCollaborator(userIdSql) {
  return `(e.id_abogado_responsable = ${userIdSql}
    OR EXISTS (
      SELECT 1 FROM lexinorma_private.expediente_colaboradores ec
      WHERE ec.id_expediente = e.id_expediente AND ec.id_usuario = ${userIdSql}
    ))`
}
