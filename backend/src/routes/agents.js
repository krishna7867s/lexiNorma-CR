import { Router, json } from 'express'
import { createAgentsController } from '../controllers/agentsController.js'
import { requireRoles } from '../middlewares/authMiddleware.js'
import {
  validateAuditQuery,
  validateBody,
  validateConversionBody,
  validateIdBody,
  validatePrivacyBody,
  validateQuery,
  validateReportBody,
} from '../middlewares/validate.js'
import { createAgentsModel } from '../models/agentsModel.js'
import { agents, review, staff } from '../services/agentAccess.js'

const caseRoles = [...staff, 'Cliente']

export function createAgentsRouter({ pool, providers, requireSession, sameOrigin, aiClient }) {
  const router = Router()
  const agentsModel = createAgentsModel(pool)
  const controller = createAgentsController({ pool, providers, agentsModel, aiClient })

  router.use(requireSession)

  router.get('/', controller.list)
  router.get('/expedientes', requireRoles(caseRoles), controller.listCases)
  router.get('/facturas/:code', requireRoles(caseRoles), controller.listInvoices)
  router.post('/facturas', requireRoles(staff), sameOrigin, json({ limit: '16kb' }), controller.readInvoice)
  router.post('/facturas/confirmar', requireRoles(['Colaborador']), sameOrigin, json({ limit: '16kb' }), validateBody(validateIdBody), controller.confirmInvoice)
  router.post('/conversion', requireRoles(agents[1].roles), sameOrigin, json({ limit: '16kb' }), validateBody(validateConversionBody), controller.convert)
  router.get('/consultas/:code', requireRoles(caseRoles), controller.listTickets)
  router.post('/consultas', requireRoles(caseRoles), sameOrigin, json({ limit: '16kb' }), controller.submitTicket)
  router.post('/consultas/responder', requireRoles(staff), sameOrigin, json({ limit: '16kb' }), validateBody(validateIdBody), controller.replyTicket)
  router.post('/reportes', requireRoles(review), sameOrigin, json({ limit: '16kb' }), validateBody(validateReportBody), controller.report)
  router.post('/privacidad', requireRoles(agents[4].roles), sameOrigin, json({ limit: '16kb' }), validateBody(validatePrivacyBody), controller.privacy)
  router.get('/comunicados', requireRoles(staff), controller.listAnnouncements)
  router.post('/comunicados', requireRoles(staff), sameOrigin, json({ limit: '16kb' }), controller.createAnnouncement)
  router.post('/comunicados/guardar', requireRoles(staff), sameOrigin, json({ limit: '16kb' }), validateBody(validateIdBody), controller.saveAnnouncement)
  router.get('/bitacora', requireRoles(review), validateQuery(validateAuditQuery), controller.auditLog)

  return router
}
