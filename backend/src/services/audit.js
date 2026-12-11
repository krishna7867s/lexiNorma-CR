import { isIP } from 'node:net'

export function createAuditRecorder(pool) {
  if (!pool) return async () => {}
  return async ({ actor = null, action, resource, ip }) => {
    await pool.query(
      'INSERT INTO lexinorma_private.auditoria_general (actor, accion, recurso, ip) VALUES ($1, $2, $3, $4)',
      [actor, action, resource, typeof ip === 'string' && isIP(ip) ? ip : null],
    )
  }
}
