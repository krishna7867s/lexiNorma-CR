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

    async listGeneralAudit({ from, to, folio, action }) {
      const { rows } = await pool.query(
        `SELECT id_evento::text AS folio, actor::text, accion, recurso, host(ip) AS ip, creado_en AS fecha
         FROM lexinorma_private.auditoria_general
         WHERE ($1::date IS NULL OR creado_en >= ($1::date::timestamp AT TIME ZONE 'America/Costa_Rica'))
           AND ($2::date IS NULL OR creado_en < (($2::date + 1)::timestamp AT TIME ZONE 'America/Costa_Rica'))
           AND ($3::bigint IS NULL OR id_evento = $3)
           AND ($4::text IS NULL OR accion = $4)
         ORDER BY id_evento DESC LIMIT 100`,
        [from, to, folio, action],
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

    async listApprovals() {
      const { rows } = await pool.query(
        `SELECT a.id_aprobacion::text AS folio, a.decision,
           CASE WHEN a.id_factura IS NOT NULL THEN 'factura' ELSE 'comunicado' END AS tipo,
           COALESCE(a.id_factura::text, a.id_comunicado::text) AS recurso_id,
           e.codigo_caso, f.numero_factura, p.nombre_razon_social AS emisor,
           u.nombre_completo AS responsable, a.comentario, a.creado_en AS fecha
         FROM public.aprobaciones a
         LEFT JOIN public.facturas f ON f.id_factura = a.id_factura
         LEFT JOIN public.proveedores_clientes_hacienda p USING (id_entidad)
         LEFT JOIN public.expedientes e ON e.id_expediente = f.id_expediente
         LEFT JOIN public.usuarios u ON u.id_usuario = a.id_usuario
         ORDER BY a.id_aprobacion DESC LIMIT 100`,
      )
      return rows
    },
  }
}
