import { Router, json } from 'express'
import { createCasesController } from '../controllers/casesController.js'
import { requireRoles } from '../middlewares/authMiddleware.js'
import { id, staff } from '../services/agentAccess.js'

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
  router.use(requireSession, requireRoles(staff))
  const requireAdmin = requireRoles(['Administrador'])
  router.get('/', async (_req, res) => {
    res.json(await cases.listManaged(res.locals.actor))
  })
  router.get('/asignables', requireAdmin, async (_req, res) => {
    res.json(await cases.listAssignees())
  })
  router.post('/', requireAdmin, sameOrigin, json({ limit: '16kb' }), async (req, res) => {
    res.status(201).json(await cases.createAssigned(req.body ?? {}))
  })
  router.put('/:id', sameOrigin, json({ limit: '16kb' }), async (req, res) => {
    res.json(await cases.updateManaged(res.locals.actor, id(req.params.id), req.body ?? {}))
  })
  router.get('/:id/colaboradores', requireAdmin, async (req, res) => {
    res.json(await cases.listAdditionalCollaborators(id(req.params.id)))
  })
  router.put('/:id/colaboradores/:userId', requireAdmin, sameOrigin, async (req, res) => {
    await cases.setAdditionalCollaborator(id(req.params.id), id(req.params.userId), true)
    res.status(204).end()
  })
  router.delete('/:id/colaboradores/:userId', requireAdmin, sameOrigin, async (req, res) => {
    await cases.setAdditionalCollaborator(id(req.params.id), id(req.params.userId), false)
    res.status(204).end()
  })
  return router
}
