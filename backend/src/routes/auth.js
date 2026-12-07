import { Router, json } from 'express'
import cookieParser from 'cookie-parser'
import { createCaseManagementRouter, createCasesRouter } from './cases.js'
import { createLegalRouter } from './legal.js'
import { createAgentsRouter } from './agents.js'
import { createIntegrationsRouter } from './integrations.js'
import { createAutomationRouter } from './automation.js'
import { createGovernanceRouter } from './governance.js'
import { createAuthController } from '../controllers/authController.js'
import { createRequireSession, createSameOrigin } from '../middlewares/authMiddleware.js'
import { createRateLimiter } from '../middlewares/rateLimit.js'
import {
  validateBody,
  validateForgotPasswordBody,
  validateRegisterBody,
  validateResetPasswordBody,
} from '../middlewares/validate.js'
import { createAiClient } from '../services/aiClient.js'
import { createMailer } from '../services/mailer.js'

export function createApiRouter({
  accounts,
  cases,
  pool,
  providers,
  secret,
  ttl,
  secure,
  origin,
  mailer = createMailer(),
  aiClient = createAiClient(),
}) {
  const router = Router()
  const sameOrigin = createSameOrigin(origin)
  const requireSession = createRequireSession(accounts, secret)
  const authRateLimit = createRateLimiter({
    keyGenerator: (req) => `${req.ip ?? 'local'}:${String(req.body?.email ?? req.body?.correo ?? '').trim().toLowerCase()}`,
  })
  const controller = createAuthController({ accounts, mailer, secret, ttl, secure, origin })

  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store')
    next()
  })
  router.use(cookieParser())

  router.post('/auth/login', sameOrigin, json({ limit: '4kb' }), authRateLimit, controller.login)
  router.get('/auth/session', requireSession, controller.session)
  router.post('/auth/logout', sameOrigin, controller.logout)
  router.post('/auth/register', sameOrigin, json({ limit: '8kb' }), authRateLimit, validateBody(validateRegisterBody), controller.register)
  router.post('/auth/forgot-password', sameOrigin, json({ limit: '4kb' }), authRateLimit, validateBody(validateForgotPasswordBody), controller.forgotPassword)
  router.post('/auth/reset-password', sameOrigin, json({ limit: '4kb' }), authRateLimit, validateBody(validateResetPasswordBody), controller.resetPassword)

  router.use('/', createGovernanceRouter({ accounts, mailer, requireSession, sameOrigin, secure }))
  router.use('/expedientes', createCasesRouter(cases, requireSession))
  router.use('/gestion/expedientes', createCaseManagementRouter(cases, requireSession, sameOrigin))
  if (pool) router.use('/juridico', createLegalRouter(pool, requireSession, sameOrigin, aiClient))
  if (pool) router.use('/agentes', createAgentsRouter({ pool, providers, requireSession, sameOrigin, aiClient }))
  if (providers) router.use('/integraciones', createIntegrationsRouter({ providers, requireSession, sameOrigin }))
  if (pool && providers) router.use('/automatizaciones', createAutomationRouter(pool, providers))

  return router
}
