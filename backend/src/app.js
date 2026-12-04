import express from 'express'
import healthRouter from './routes/health.js'
import { handleError } from './middlewares/handleError.js'
import { securityHeaders } from './middlewares/securityHeaders.js'

export function createApp(apiRouter, { secure = false } = {}) {
  const app = express()

  app.disable('x-powered-by')
  app.use(securityHeaders({ secure }))
  app.use('/api/health', healthRouter)
  if (apiRouter) app.use('/api', apiRouter)
  app.use((_req, _res, next) => {
    next(Object.assign(new Error('Ruta no encontrada.'), { status: 404 }))
  })
  app.use(handleError)

  return app
}

export default createApp()
