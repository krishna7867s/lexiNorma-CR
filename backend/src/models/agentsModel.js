import { loggedAgents } from '../services/agentAccess.js'
import { assignedCollaborator } from '../services/caseAccess.js'

export function createAgentsModel(pool) {
  return {
    async listCasesForActor(role, userId) {
      const { rows } = await pool.query(
        `SELECT codigo_caso AS code, titulo AS title FROM public.expedientes e
         WHERE $1 = 'Administrador' OR ($1 = 'Cliente' AND id_cliente = $2)
            OR ($1 = 'Colaborador' AND ${assignedCollaborator('$2')})
         ORDER BY codigo_caso`,
        [role, userId],
      )
      return rows
    },

    async listAuditLog({ from, to, state, agent, folio }) {
      const { rows } = await pool.query(
        `SELECT id_bitacora::text AS folio, nombre_agente AS agente, id_usuario::text AS actor,
           rol_ejecutor AS rol, creado_en AS fecha, estado_ejecucion AS estado, entrada_resumida AS resumen
         FROM public.bitacoras_agentes
         WHERE ($1::date IS NULL OR (creado_en AT TIME ZONE 'America/Costa_Rica')::date >= $1)
           AND ($2::date IS NULL OR (creado_en AT TIME ZONE 'America/Costa_Rica')::date <= $2)
           AND ($3::text IS NULL OR estado_ejecucion = $3)
           AND nombre_agente = ANY($4::text[]) AND version_plantilla IN ('bloque-5', 'bloque-4', 'ia-v1')
           AND ($5::text IS NULL OR nombre_agente = $5)
           AND ($6::bigint IS NULL OR id_bitacora = $6)
         ORDER BY id_bitacora DESC LIMIT 100`,
        [from, to, state, loggedAgents, agent, folio],
      )
      return rows
    },
  }
}
