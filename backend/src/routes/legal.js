import { Router, json } from 'express'
import { createLegalController } from '../controllers/legalController.js'
import { requireRoles } from '../middlewares/authMiddleware.js'
import { staff } from '../services/agentAccess.js'

export function createLegalRouter(pool, requireSession, sameOrigin, aiClient) {
  const router = Router()
  const controller = createLegalController(pool, aiClient)
  const readers = [...staff, 'Cliente']
  const parse = json({ limit: '8kb' })

  router.use(requireSession)
  router.post('/:code/consulta', requireRoles(readers), sameOrigin, parse, controller.query)
  router.post('/:code/contradicciones', requireRoles(staff), sameOrigin, parse, controller.contradictions)
  router.get('/:code/citas/:fragment', requireRoles(readers), controller.citation)

  return router
}
