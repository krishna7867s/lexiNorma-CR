import { Router } from 'express'
import { createCasesController } from '../controllers/casesController.js'
import { requireRoles } from '../middlewares/authMiddleware.js'

export function createCasesRouter(cases, requireSession) {
  const router = Router()
  const controller = createCasesController(cases)

  router.use(requireSession, requireRoles(['Cliente']))
  router.get('/', controller.list)
  router.get('/:code', controller.getOne)
  router.get('/:code/documentos/:documentId', controller.getDocument)

  return router
}
