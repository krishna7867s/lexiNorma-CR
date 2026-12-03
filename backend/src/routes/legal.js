import { Router, json } from 'express'
import { fail, staff } from '../services/agentAccess.js'
import { legalOperation, openCitation } from '../services/legalEvidence.js'

export function createLegalRouter(pool, requireSession, sameOrigin) {
  const router = Router()
  router.use(requireSession)

  function allow(roles) {
    return (_req, res, next) => {
      const { userId, profile } = res.locals.session
      const role = roles.find(candidate => profile.roles.includes(candidate))
      if (!role) fail(403, 'Acceso restringido.')
      res.locals.actor = { userId, role }
      next()
    }
  }

  const readers = [...staff, 'Cliente']
  const parse = json({ limit: '8kb' })
  router.post('/:code/consulta', allow(readers), sameOrigin, parse, async (req, res) => {
    res.json(await legalOperation(pool, res.locals.actor, req.params.code, req.body ?? {}, false))
  })
  router.post('/:code/contradicciones', allow(staff), sameOrigin, parse, async (req, res) => {
    res.json(await legalOperation(pool, res.locals.actor, req.params.code, req.body ?? {}, true))
  })
  router.get('/:code/citas/:fragment', allow(readers), async (req, res) => {
    const citation = await openCitation(pool, res.locals.actor, req.params.code, req.query.fecha, req.params.fragment)
    if (!citation) fail(404, 'La cita no está disponible para esa fecha.')
    res.json(citation)
  })
  return router
}
