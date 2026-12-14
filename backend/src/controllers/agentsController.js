import { createAuditRecorder } from '../services/audit.js'
import { agentLog, agents, transaction } from '../services/agentAccess.js'
import * as operations from '../services/agentOperations.js'

export function createAgentsController({ pool, providers, agentsModel, aiClient }) {
  async function executeLogged(agent, actor, summary, operation) {
    let result
    try {
      result = await transaction(pool, async db => {
        const output = await operation(db, actor)
        await agentLog(db, agent, actor, output.estado === 'pendiente_revision' ? 'pendiente' : 'completada', summary)
        return output
      })
    } catch (error) {
      await agentLog(pool, agent, actor, 'error', summary)
      throw error
    }
    return result
  }

  return {
    list(_req, res) {
      const { roles } = res.locals.session.profile
      res.json(
        agents
          .filter(agent => agent.roles.some(role => roles.includes(role)))
          .map(({ id, name }) => ({ id, name })),
      )
    },

    async listCases(_req, res) {
      const { role, userId } = res.locals.actor
      res.json(await agentsModel.listCasesForActor(role, userId))
    },

    async listInvoices(req, res) {
      res.json(await operations.invoices(pool, res.locals.actor, req.params.code))
    },

    async readInvoice(req, res) {
      res.json(await executeLogged('facturas', res.locals.actor, 'Lectura de factura estructurada',
        (db, actor) => operations.readInvoice(db, actor, req.body ?? {}, providers, { aiClient })))
    },

    async confirmInvoice(req, res) {
      res.json(await executeLogged('facturas', res.locals.actor, 'Confirmación de factura',
        async (db, actor) => {
          const invoice = await operations.confirmInvoice(db, actor, req.body ?? {}, providers)
          await createAuditRecorder(db)({ actor: actor.userId, action: 'aprobacion_factura', resource: 'factura:' + invoice.id, ip: req.ip })
          return invoice
        }))
    },

    async voidInvoice(req, res) {
      res.json(await executeLogged('facturas', res.locals.actor, 'Anulación interna de factura',
        (db, actor) => operations.voidInvoice(db, actor, req.body ?? {})))
    },

    async convert(req, res) {
      res.json(await executeLogged('conversion', res.locals.actor, 'Conversión USD a CRC',
        (db) => operations.convert(db, providers, req.validatedBody ?? req.body ?? {}, aiClient)))
    },

    async listTickets(req, res) {
      res.json(await operations.tickets(pool, res.locals.actor, req.params.code))
    },

    async submitTicket(req, res) {
      res.json(await executeLogged('consultas', res.locals.actor, 'Clasificación de ticket',
        (db, actor) => operations.submitTicket(db, actor, req.body ?? {}, aiClient)))
    },

    async replyTicket(req, res) {
      res.json(await executeLogged('consultas', res.locals.actor, 'Publicación de respuesta',
        (db, actor) => operations.sendTicket(db, actor, req.body ?? {})))
    },

    async advanceTicket(req, res) {
      res.json(await executeLogged('consultas', res.locals.actor, 'Cambio de estado de ticket',
        (db, actor) => operations.advanceTicket(db, actor, req.body ?? {})))
    },

    async report(req, res) {
      res.json(await executeLogged('reportes', res.locals.actor, 'Cálculo de métricas por periodo',
        (db) => operations.report(db, req.validatedBody ?? req.body ?? {}, aiClient)))
    },

    async privacy(req, res) {
      res.json(await executeLogged('privacidad', res.locals.actor, 'Revisión de campos de formulario',
        () => operations.privacy(req.validatedBody ?? req.body ?? {})))
    },

    async listAnnouncements(_req, res) {
      res.json(await operations.announcements(pool, res.locals.actor))
    },

    async createAnnouncement(req, res) {
      res.json(await executeLogged('comunicados', res.locals.actor, 'Creación de borrador',
        (db, actor) => operations.announcement(db, actor, req.body ?? {}, aiClient)))
    },

    async saveAnnouncement(req, res) {
      res.json(await executeLogged('comunicados', res.locals.actor, 'Revisión de borrador',
        async (db, actor) => {
          const draft = await operations.saveAnnouncement(db, actor, req.body ?? {})
          if (draft.estado === 'aprobado') {
            await createAuditRecorder(db)({ actor: actor.userId, action: 'aprobacion_comunicado', resource: 'comunicado:' + draft.id, ip: req.ip })
          }
          return draft
        }))
    },

    async generalAudit(req, res) {
      res.json(await agentsModel.listGeneralAudit(req.validatedQuery))
    },

    async auditLog(req, res) {
      res.json(await agentsModel.listAuditLog(req.validatedQuery))
    },

    async listApprovals(_req, res) {
      res.json(await agentsModel.listApprovals())
    },
  }
}
