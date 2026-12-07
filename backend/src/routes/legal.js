import { Router, json, raw } from 'express'
import { createLegalController } from '../controllers/legalController.js'
import { requireRoles } from '../middlewares/authMiddleware.js'
import { listContractSeries, pdfLimit, publishContract, uploadContract } from '../services/contractUploads.js'
import { scopedCase } from '../services/agentOperations.js'
import { fail, staff } from '../services/agentAccess.js'

export function createLegalRouter(pool, requireSession, sameOrigin, aiClient) {
  const router = Router()
  const controller = createLegalController(pool, aiClient)
  const readers = [...staff, 'Cliente']
  const parse = json({ limit: '8kb' })

  router.use(requireSession)
  router.post('/:code/consulta', requireRoles(readers), sameOrigin, parse, controller.query)
  router.post('/:code/contradicciones', requireRoles(staff), sameOrigin, parse, controller.contradictions)
  router.get('/:code/citas/:fragment', requireRoles(readers), controller.citation)

  const collaborator = requireRoles(['Colaborador'])
  router.get('/:code/contratos', collaborator, async (req, res) => {
    res.json(await listContractSeries(pool, res.locals.actor, req.params.code))
  })
  router.post('/:code/contratos/:version/publicar', collaborator, sameOrigin, json({ limit: '128kb' }), async (req, res) => {
    res.json(await publishContract(pool, res.locals.actor, req.params.code, req.params.version, req.body ?? {}))
  })
  router.post('/:code/contratos', collaborator, sameOrigin, async (req, res, next) => {
    await scopedCase(pool, res.locals.actor, req.params.code)
    if (!req.is('application/pdf')) fail(415, 'El archivo debe ser application/pdf.')
    if (req.get('content-encoding') && req.get('content-encoding') !== 'identity') {
      fail(415, 'Enviá el PDF sin compresión HTTP.')
    }
    next()
  }, raw({ type: 'application/pdf', limit: pdfLimit, inflate: false }), async (req, res) => {
    res.status(201).json(await uploadContract(pool, res.locals.actor, req.params.code, req.query, req.body))
  })

  return router
}
