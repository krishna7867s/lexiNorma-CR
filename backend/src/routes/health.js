import { Router } from 'express'

export function createHealthRouter(readinessCheck) {
  const router = Router()

  router.get('/', (_req, res) => {
    res.set('Cache-Control', 'no-store').json({ status: 'ok' })
  })

  router.get('/ready', async (_req, res) => {
    if (typeof readinessCheck !== 'function') {
      return res.set('Cache-Control', 'no-store').status(503).json({
        status: 'unavailable',
        dependencies: { database: 'not_configured' },
      })
    }

    try {
      await readinessCheck()
      return res.set('Cache-Control', 'no-store').json({
        status: 'ready',
        dependencies: { database: 'ok' },
      })
    } catch {
      return res.set('Cache-Control', 'no-store').status(503).json({
        status: 'unavailable',
        dependencies: { database: 'unavailable' },
      })
    }
  })

  return router
}
