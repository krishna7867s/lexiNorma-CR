import { Router, json } from 'express'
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

export function createCaseManagementRouter(cases, requireSession, sameOrigin) {
  const router = Router()
  router.use(requireSession, requireRoles(['Administrador']))
  router.get('/asignables', async (_req, res) => {
    res.json(await cases.listAssignees())
  })
  router.post('/', sameOrigin, json({ limit: '16kb' }), async (req, res) => {
    res.status(201).json(await cases.createAssigned(req.body ?? {}))
  })
  return router
}
