import { Router, json, raw } from 'express'
import { createAgentsController } from '../controllers/agentsController.js'
import { requireRoles } from '../middlewares/authMiddleware.js'
import {
  validateAuditQuery,
  validateGeneralAuditQuery,
  validateBody,
  validateConversionBody,
  validateInvoiceApprovalBody,
  validateIdBody,
  validatePrivacyBody,
  validateQuery,
  validateReportBody,
} from '../middlewares/validate.js'
import { createAgentsModel } from '../models/agentsModel.js'
import { agents, fail, review, staff } from '../services/agentAccess.js'
import { scopedCase } from '../services/agentOperations.js'
import { extractInvoice, invoiceTypes, invoiceUploadLimit } from '../services/invoiceImport.js'
import { summarizeCurrencies } from '../services/multicurrencySummary.js'
import { recalculateIndicator } from '../services/reportMetrics.js'

const caseRoles = [...staff, 'Cliente']

export function createAgentsRouter({ pool, providers, requireSession, sameOrigin, aiClient }) {
  const router = Router()
  const agentsModel = createAgentsModel(pool)
  const controller = createAgentsController({ pool, providers, agentsModel, aiClient })

  router.use(requireSession)

  router.get('/', controller.list)
  router.get('/expedientes', requireRoles(caseRoles), controller.listCases)
  router.get('/facturas/:code', requireRoles(caseRoles), controller.listInvoices)
  router.post('/facturas/:code/extraer', requireRoles(staff), sameOrigin, async (req, res, next) => {
    const record = await scopedCase(pool, res.locals.actor, req.params.code)
    if (record.estado.toLowerCase() === 'cerrado') fail(409, 'El expediente cerrado es de solo lectura.')
    if (!req.is(invoiceTypes)) fail(415, 'Elegí una factura XML, PDF, JPG o PNG.')
    next()
  }, raw({ type: invoiceTypes, limit: invoiceUploadLimit, inflate: false }), async (req, res) => {
    res.json(await extractInvoice(req.body, req.is(invoiceTypes)))
  })
  router.post('/facturas', requireRoles(staff), sameOrigin, json({ limit: '16kb' }), controller.readInvoice)
  router.post('/facturas/confirmar', requireRoles(['Colaborador']), sameOrigin, json({ limit: '16kb' }), validateBody(validateInvoiceApprovalBody), controller.confirmInvoice)
  router.post('/facturas/anular', requireRoles(staff), sameOrigin, json({ limit: '16kb' }), validateBody(validateIdBody), controller.voidInvoice)
  router.post('/conversion', requireRoles(agents[1].roles), sameOrigin, json({ limit: '16kb' }), validateBody(validateConversionBody), controller.convert)
  router.get('/conversion/resumen', requireRoles(agents[1].roles), async (req, res) => {
    res.json(await summarizeCurrencies(pool, res.locals.actor, req.query))
  })
  router.get('/consultas/:code', requireRoles(caseRoles), controller.listTickets)
  router.post('/consultas', requireRoles(caseRoles), sameOrigin, json({ limit: '16kb' }), controller.submitTicket)
  router.post('/consultas/responder', requireRoles(staff), sameOrigin, json({ limit: '16kb' }), validateBody(validateIdBody), controller.replyTicket)
  router.post('/consultas/estado', requireRoles(staff), sameOrigin, json({ limit: '16kb' }), validateBody(validateIdBody), controller.advanceTicket)
  router.post('/reportes', requireRoles(review), sameOrigin, json({ limit: '16kb' }), validateBody(validateReportBody), controller.report)
  router.get('/reportes/indicadores/:indicator', requireRoles(review), async (req, res) => {
    res.json(await recalculateIndicator(pool, req.query, req.params.indicator))
  })
  router.post('/privacidad', requireRoles(agents[4].roles), sameOrigin, json({ limit: '16kb' }), validateBody(validatePrivacyBody), controller.privacy)
  router.get('/comunicados', requireRoles(staff), controller.listAnnouncements)
  router.post('/comunicados', requireRoles(staff), sameOrigin, json({ limit: '16kb' }), controller.createAnnouncement)
  router.post('/comunicados/guardar', requireRoles(staff), sameOrigin, json({ limit: '16kb' }), validateBody(validateIdBody), controller.saveAnnouncement)
  router.get('/auditoria-general', requireRoles(review), validateQuery(validateGeneralAuditQuery), controller.generalAudit)
  router.get('/bitacora', requireRoles(review), validateQuery(validateAuditQuery), controller.auditLog)
  router.get('/aprobaciones', requireRoles(review), controller.listApprovals)

  return router
}
