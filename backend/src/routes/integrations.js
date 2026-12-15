import { Router, json } from 'express'
import { createIntegrationsController } from '../controllers/integrationsController.js'
import { requireRoles } from '../middlewares/authMiddleware.js'
import { financial, staff } from '../services/agentAccess.js'

export function createIntegrationsRouter({ providers, requireSession, sameOrigin }) {
  const router = Router()
  const controller = createIntegrationsController(providers)

  router.use(requireSession)
  router.get('/tipo-cambio', requireRoles([...financial, 'Cliente']), controller.getExchange)
  router.post('/tipo-cambio', requireRoles(staff), sameOrigin, controller.refreshExchange)
  router.post('/hacienda', requireRoles(staff), sameOrigin, json({ limit: '1kb' }), controller.queryHacienda)

  return router
}
