import express from 'express'
import { join } from 'node:path'
import { createHealthRouter } from './routes/health.js'
import { handleError } from './middlewares/handleError.js'
import { securityHeaders } from './middlewares/securityHeaders.js'
import { createRateLimiter } from './middlewares/rateLimit.js'

export function createApp(apiRouter, { secure = false, webRoot, readinessCheck } = {}) {
  const app = express()

  app.disable('x-powered-by')
  app.use(securityHeaders({ secure }))
  app.use('/api/health', createHealthRouter(readinessCheck))
  if (apiRouter) app.use('/api', createRateLimiter({ windowMs: 60_000, max: 100 }), apiRouter)
  if (webRoot) {
    const serveAssets = express.static(webRoot)
    app.use((req, res, next) => {
      if (/^\/api(?:\/|$)/i.test(req.path)) return next()
      serveAssets(req, res, next)
    })
    app.get(/^(?!\/api(?:\/|$))(?!.*\.[^/]+$).*/i, (req, res, next) => {
      if (!req.accepts('html')) return next()
      res.sendFile(join(webRoot, 'index.html'), { headers: { 'Cache-Control': 'no-cache' } })
    })
  }
  app.use((_req, _res, next) => {
    next(Object.assign(new Error('Ruta no encontrada.'), { status: 404 }))
  })
  app.use(handleError)

  return app
}

export default createApp()
