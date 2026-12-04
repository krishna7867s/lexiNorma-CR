import { Router, json } from 'express'
import { createIntegrationsController } from '../controllers/integrationsController.js'
import { requireRoles } from '../middlewares/authMiddleware.js'
import { financial, staff } from '../services/agentAccess.js'

export function createIntegrationsRouter({ providers, requireSession, sameOrigin }) {
  const router = Router()
  const controller = createIntegrationsController(providers)

  router.use(requireSession)
  router.get('/bccr', requireRoles(financial), controller.getBccr)
  router.post('/bccr', requireRoles(staff), sameOrigin, controller.refreshBccr)
  router.post('/hacienda', requireRoles(['Administrador']), sameOrigin, json({ limit: '1kb' }), controller.queryHacienda)

  return router
}
