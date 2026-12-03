import { Router, json } from 'express'
import { financial, staff, todayCR } from '../services/agentAccess.js'

export function createIntegrationsRouter({ providers, requireSession, sameOrigin }) {
  const router = Router()
  router.use(requireSession)

  function allow(roles) {
    return (_req, res, next) => {
      if (roles.some(role => res.locals.session.profile.roles.includes(role))) return next()
      res.status(403).json({ error: { message: 'Acceso restringido.' } })
    }
  }

  router.get('/bccr', allow(financial), async (_req, res) => {
    const result = await providers.exchangeFor(todayCR())
    if (!result) return res.status(503).json({ error: { message: 'No hay una lectura disponible.' } })
    res.json({ ...result, aviso: 'Última lectura registrada.' })
  })
  router.post('/bccr', allow(staff), sameOrigin, async (_req, res) => {
    const result = await providers.refreshExchange()
    res.status(result.fecha ? 200 : 503).json(result)
  })
  router.post('/hacienda', allow(['Administrador']), sameOrigin, json({ limit: '1kb' }), async (req, res) => {
    const result = await providers.hacienda(req.body?.identificacion)
    res.status(result.estado === 'error_proveedor' ? 503 : 200).json(result)
  })
  return router
}
