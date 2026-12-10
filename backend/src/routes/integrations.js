import { Router, json } from 'express'
import { createIntegrationsController } from '../controllers/integrationsController.js'
import { requireRoles } from '../middlewares/authMiddleware.js'
import { financial, staff } from '../services/agentAccess.js'

export function createIntegrationsRouter({ providers, requireSession, sameOrigin }) {
  const router = Router()
  const controller = createIntegrationsController(providers)

  router.use(requireSession)
  // El tipo de cambio es un dato público del BCCR: los clientes solo pueden leer la última lectura guardada.
  router.get('/bccr', requireRoles([...financial, 'Cliente']), controller.getBccr)
  router.post('/bccr', requireRoles(staff), sameOrigin, controller.refreshBccr)
  router.post('/hacienda', requireRoles(staff), sameOrigin, json({ limit: '1kb' }), controller.queryHacienda)

  return router
}
