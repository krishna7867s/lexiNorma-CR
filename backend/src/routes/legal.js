import { Router, json, raw } from 'express'
import { createLegalController } from '../controllers/legalController.js'
import { requireRoles } from '../middlewares/authMiddleware.js'
import { contractLimit, contractMedia, listContractSeries, publishContract, retryContractIndex, uploadContract } from '../services/contractUploads.js'
import { scopedCase } from '../services/agentOperations.js'
import { fail, staff } from '../services/agentAccess.js'
import { assignContradictionTask, closeContradictionTask, listContradictionTasks } from '../services/contradictionTasks.js'
import { changeContractValidity, listContractHistory } from '../services/contractValidity.js'

export function createLegalRouter(pool, requireSession, sameOrigin, aiClient, audit) {
  const router = Router()
  const controller = createLegalController(pool, aiClient, audit)
  const readers = [...staff, 'Cliente']
  const parse = json({ limit: '8kb' })

  router.use(requireSession)
  router.post('/:code/consulta', requireRoles(readers), sameOrigin, parse, controller.query)
  router.post('/:code/contradicciones', requireRoles(staff), sameOrigin, parse, controller.contradictions)
  router.get('/:code/contradicciones', requireRoles(staff), controller.contradictionDrafts)
  router.get('/:code/contradicciones/:folio', requireRoles(staff), controller.contradictionDraft)
  router.get('/:code/tareas-contradicciones', requireRoles(staff), async (req, res) => {
    res.json(await listContradictionTasks(pool, res.locals.actor, req.params.code))
  })
  router.post('/:code/contradicciones/:folio/tarea', requireRoles(staff), sameOrigin, parse, async (req, res) => {
    await assignContradictionTask(pool, res.locals.actor, req.params.code, req.params.folio, req.body ?? {})
    res.status(204).end()
  })
  router.post('/:code/contradicciones/:folio/tarea/cerrar', requireRoles(staff), sameOrigin, async (req, res) => {
    await closeContradictionTask(pool, res.locals.actor, req.params.code, req.params.folio)
    res.status(204).end()
  })
  router.get('/:code/citas/:fragment', requireRoles(readers), controller.citation)
  router.get('/:code/citas/:fragment/vigencia-actual', requireRoles(readers), controller.currentValidity)

  const contractStaff = requireRoles(staff)
  const mediaTypes = Object.keys(contractMedia)
  router.get('/:code/contratos', contractStaff, async (req, res) => {
    res.json(await listContractSeries(pool, res.locals.actor, req.params.code))
  })
  router.get('/:code/contratos/historial', contractStaff, async (req, res) => {
    const record = await scopedCase(pool, res.locals.actor, req.params.code)
    res.json(await listContractHistory(pool, record.id_expediente))
  })
  router.post('/:code/contratos/:version/vigencia', contractStaff, sameOrigin, json({ limit: '4kb' }), async (req, res) => {
    res.json(await changeContractValidity(pool, res.locals.actor, req.params.code, req.params.version, req.body ?? {}))
  })
  router.post('/:code/contratos/:version/publicar', contractStaff, sameOrigin, json({ limit: '128kb' }), async (req, res) => {
    res.json(await publishContract(pool, res.locals.actor, req.params.code, req.params.version, req.body ?? {}))
  })
  router.post('/:code/contratos/:version/reindexar', contractStaff, sameOrigin, async (req, res) => {
    res.json(await retryContractIndex(pool, res.locals.actor, req.params.code, req.params.version))
  })
  router.post('/:code/contratos', contractStaff, sameOrigin, async (req, res, next) => {
    await scopedCase(pool, res.locals.actor, req.params.code)
    if (!req.is(mediaTypes)) fail(415, 'Elegí un archivo PDF, DOCX o TXT.')
    if (req.get('content-encoding') && req.get('content-encoding') !== 'identity') {
      fail(415, 'Enviá el archivo sin compresión HTTP.')
    }
    next()
  }, raw({ type: mediaTypes, limit: contractLimit, inflate: false }), async (req, res) => {
    const format = contractMedia[req.is(mediaTypes)]
    res.status(201).json(await uploadContract(pool, res.locals.actor, req.params.code, req.query, req.body, format))
  })

  return router
}
