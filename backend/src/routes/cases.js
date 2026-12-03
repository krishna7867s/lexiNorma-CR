import { Router } from 'express'

export function createCasesRouter(cases, requireSession) {
  const router = Router()

  router.use(requireSession, (_req, res, next) => {
    if (!res.locals.session.profile.roles.includes('Cliente')) {
      return res.status(403).json({ error: { message: 'Acceso restringido.' } })
    }
    next()
  })

  router.get('/', async (_req, res) => {
    res.json(await cases.listForClient(res.locals.session.userId))
  })

  router.get('/:code', async (req, res) => {
    const record = await cases.findForClient(res.locals.session.userId, req.params.code)
    if (!record) {
      return res.status(404).json({ error: { message: 'El expediente no está disponible.' } })
    }
    res.json(record)
  })

  router.get('/:code/documentos/:documentId', async (req, res) => {
    const { code, documentId } = req.params
    const validId = /^[1-9][0-9]{0,18}$/.test(documentId) &&
      BigInt(documentId) <= 9223372036854775807n
    const document = validId && await cases.findDocumentForClient(
      res.locals.session.userId, code, documentId,
    )
    if (!document) {
      return res.status(404).json({ error: { message: 'El documento no está disponible.' } })
    }
    res.json(document)
  })

  return router
}
