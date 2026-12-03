import { Router, json } from 'express'
import { agents, agentLog, date, fail, review, staff, transaction } from '../services/agentAccess.js'
import * as operations from '../services/agentOperations.js'

const caseRoles = [...staff, 'Cliente']

export function createAgentsRouter({ pool, providers, requireSession, sameOrigin }) {
  const router = Router()
  router.use(requireSession)

  function authorize(roles) {
    return (_req, res, next) => {
      const { userId, profile } = res.locals.session
      const role = roles.find(candidate => profile.roles.includes(candidate))
      if (!role) return next(Object.assign(new Error('Acceso restringido.'), { status: 403 }))
      res.locals.actor = { userId, role }
      next()
    }
  }

  function run(path, agent, roles, summary, operation) {
    router.post(path, authorize(roles), sameOrigin, json({ limit: '16kb' }), async (req, res) => {
      const actor = res.locals.actor
      let result
      try {
        result = await transaction(pool, async db => {
          const output = await operation(db, actor, req.body ?? {})
          await agentLog(db, agent, actor, output.estado === 'pendiente_revision' ? 'pendiente' : 'completada', summary)
          return output
        })
      } catch (error) {
        await agentLog(pool, agent, actor, 'error', summary)
        throw error
      }
      res.json(result)
    })
  }

  router.get('/', (_req, res) => {
    const { roles } = res.locals.session.profile
    res.json(agents.filter(agent => agent.roles.some(role => roles.includes(role)))
      .map(({ id, name }) => ({ id, name })))
  })

  router.get('/expedientes', authorize(caseRoles), async (_req, res) => {
    const { role, userId } = res.locals.actor
    const { rows } = await pool.query(
      `SELECT codigo_caso AS code, titulo AS title FROM public.expedientes
       WHERE $1 = 'Administrador' OR ($1 = 'Cliente' AND id_cliente = $2)
          OR ($1 = 'Colaborador' AND id_abogado_responsable = $2)
       ORDER BY codigo_caso`, [role, userId],
    )
    res.json(rows)
  })
  router.get('/facturas/:code', authorize(caseRoles), async (req, res) => {
    res.json(await operations.invoices(pool, res.locals.actor, req.params.code))
  })
  run('/facturas', 'facturas', staff, 'Lectura de factura estructurada',
    (db, actor, body) => operations.readInvoice(db, actor, body, providers))
  run('/facturas/confirmar', 'facturas', ['Colaborador'], 'Confirmación de factura',
    (db, actor, body) => operations.confirmInvoice(db, actor, body, providers))
  run('/conversion', 'conversion', agents[1].roles, 'Conversión USD a CRC',
    (db, _actor, body) => operations.convert(db, providers, body))
  router.get('/consultas/:code', authorize(caseRoles), async (req, res) => {
    res.json(await operations.tickets(pool, res.locals.actor, req.params.code))
  })
  run('/consultas', 'consultas', caseRoles, 'Clasificación de ticket', operations.submitTicket)
  run('/consultas/responder', 'consultas', staff, 'Publicación de respuesta', operations.sendTicket)
  run('/reportes', 'reportes', review, 'Cálculo de métricas por periodo', (db, _actor, body) => operations.report(db, body))
  run('/privacidad', 'privacidad', agents[4].roles, 'Revisión de campos de formulario', (_db, _actor, body) => operations.privacy(body))
  router.get('/comunicados', authorize(staff), async (_req, res) => {
    res.json(await operations.announcements(pool, res.locals.actor))
  })
  run('/comunicados', 'comunicados', staff, 'Creación de borrador', operations.announcement)
  run('/comunicados/guardar', 'comunicados', staff, 'Revisión de borrador', operations.saveAnnouncement)

  router.get('/bitacora', authorize(review), async (req, res) => {
    const from = req.query.desde === undefined ? null : date(req.query.desde)
    const to = req.query.hasta === undefined ? null : date(req.query.hasta)
    const state = req.query.estado ?? null
    if ((state !== null && !['completada', 'pendiente', 'error'].includes(state)) || (from && to && from > to)) {
      fail(400, 'Revisá el periodo o estado.')
    }
    const { rows } = await pool.query(
      `SELECT id_bitacora::text AS folio, nombre_agente AS agente, id_usuario::text AS actor,
         rol_ejecutor AS rol, creado_en AS fecha, estado_ejecucion AS estado, entrada_resumida AS resumen
       FROM public.bitacoras_agentes
       WHERE ($1::date IS NULL OR (creado_en AT TIME ZONE 'America/Costa_Rica')::date >= $1)
         AND ($2::date IS NULL OR (creado_en AT TIME ZONE 'America/Costa_Rica')::date <= $2)
         AND ($3::text IS NULL OR estado_ejecucion = $3)
         AND nombre_agente = ANY($4::text[]) AND version_plantilla = 'bloque-5'
       ORDER BY id_bitacora DESC LIMIT 100`, [from, to, state, agents.map(agent => agent.id)],
    )
    res.json(rows)
  })
  return router
}
