import { Router, json } from 'express'
import cookieParser from 'cookie-parser'
import { createCaseManagementRouter, createCasesRouter } from './cases.js'
import { createLegalRouter } from './legal.js'
import { createAgentsRouter } from './agents.js'
import { createIntegrationsRouter } from './integrations.js'
import { createAutomationRouter } from './automation.js'
import { createGovernanceRouter } from './governance.js'
import { createUserManagementRouter } from './userManagement.js'
import { createAuditRecorder } from '../services/audit.js'
import { createAuthController } from '../controllers/authController.js'
import { createRequireSession, createSameOrigin, digestToken, requireRoles } from '../middlewares/authMiddleware.js'
import { createRateLimiter } from '../middlewares/rateLimit.js'
import {
  validateBody,
  validateForgotPasswordBody,
  validateRegisterBody,
  validateResetPasswordBody,
} from '../middlewares/validate.js'
import { id } from '../services/agentAccess.js'
import { createAiClient } from '../services/aiClient.js'
import { createMailer } from '../services/mailer.js'
import { createNormativaRouter } from './normativa.js'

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
    windowMs: 60_000,
    max: Number(process.env.LOGIN_RATE_LIMIT_MAX ?? 10),
    keyGenerator: req => `${req.path}:${req.ip ?? req.socket.remoteAddress ?? 'unknown'}`,
  })
  const recoveryRateLimit = createRateLimiter({
    windowMs: 3_600_000,
    max: 3,
    keyGenerator: req => digestToken(req.validatedBody.email),
  })
  const audit = createAuditRecorder(pool)
  const controller = createAuthController({ accounts, mailer, secret, ttl, secure, origin, audit })

  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store')
    next()
  })
  router.use(cookieParser())

  router.post('/auth/login', sameOrigin, json({ limit: '4kb' }), authRateLimit, controller.login)
  router.post('/auth/register', sameOrigin, json({ limit: '8kb' }), authRateLimit, validateBody(validateRegisterBody), controller.register)
  router.get('/auth/session', requireSession, controller.session)
  router.post('/auth/session/rol', requireSession, sameOrigin, json({ limit: '1kb' }), controller.changeRole)
  router.post('/auth/logout', sameOrigin, controller.logout)
  router.post('/auth/forgot-password', sameOrigin, json({ limit: '4kb' }), authRateLimit, validateBody(validateForgotPasswordBody), recoveryRateLimit, controller.forgotPassword)
  router.post('/auth/reset-password', sameOrigin, json({ limit: '4kb' }), authRateLimit, validateBody(validateResetPasswordBody), controller.resetPassword)

  const requireAdmin = requireRoles(['Administrador'])
  router.use('/gestion/usuarios', createUserManagementRouter(accounts, requireSession, requireAdmin, sameOrigin))
  router.get('/gestion/acceso/bloqueos', requireSession, requireAdmin, async (_req, res) => {
    res.json(await accounts.listLockedAccounts())
  })
  router.post('/gestion/acceso/bloqueos/:userId/desbloquear', requireSession, requireAdmin, sameOrigin, async (req, res) => {
    const unlocked = await accounts.unlockAccount(id(req.params.userId), res.locals.actor.userId)
    if (!unlocked) return res.status(404).json({ error: { message: 'No hay un bloqueo activo para esa cuenta.' } })
    res.status(204).end()
  })

  router.use('/', createGovernanceRouter({ accounts, mailer, requireSession, sameOrigin, secure }))
  router.use('/expedientes', createCasesRouter(cases, requireSession))
  router.use('/gestion/expedientes', createCaseManagementRouter(cases, requireSession, sameOrigin))
  if (pool) router.use('/normativa', createNormativaRouter(pool, requireSession, sameOrigin, aiClient))
  if (pool) router.use('/juridico', createLegalRouter(pool, requireSession, sameOrigin, aiClient, audit))
  if (pool) router.use('/agentes', createAgentsRouter({ pool, providers, requireSession, sameOrigin, aiClient }))
  if (providers) router.use('/integraciones', createIntegrationsRouter({ providers, requireSession, sameOrigin }))
  if (pool && providers) router.use('/automatizaciones', createAutomationRouter(pool, providers))

  return router
}
