import { createHash, randomUUID } from 'node:crypto'
import bcrypt from 'bcryptjs'
import { Router, json } from 'express'
import cookieParser from 'cookie-parser'
import jwt from 'jsonwebtoken'
import { createCasesRouter } from './cases.js'
import { createLegalRouter } from './legal.js'
import { createAgentsRouter } from './agents.js'
import { createIntegrationsRouter } from './integrations.js'
import { createAutomationRouter } from './automation.js'

const cookieName = 'lexinorma_session'
const invalidCredentials = 'Correo o contraseña incorrectos.'
const dummyHash = bcrypt.hashSync(randomUUID(), 12)
const digest = (token) => createHash('sha256').update(token).digest('hex')

export function createApiRouter({ accounts, cases, pool, providers, secret, ttl, secure, origin }) {
  const router = Router()
  const cookieOptions = { httpOnly: true, sameSite: 'strict', secure, path: '/api' }
  const jwtOptions = { issuer: 'lexinorma-cr', audience: 'lexinorma-web' }

  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store')
    next()
  })
  router.use(cookieParser())

  function sameOrigin(req, res, next) {
    if (req.get('origin') !== origin) {
      return res.status(403).json({ error: { message: 'Origen no autorizado.' } })
    }
    next()
  }

  function readSession(req) {
    const token = req.cookies[cookieName]
    if (typeof token !== 'string') return null

    try {
      const claims = jwt.verify(token, secret, { ...jwtOptions, algorithms: ['HS256'] })
      if (typeof claims.sub === 'string' && /^\d+$/.test(claims.sub)) {
        return { userId: claims.sub, hash: digest(token) }
      }
    } catch (error) {
      if (!(error instanceof jwt.JsonWebTokenError)) throw error
    }
    return null
  }

  router.post('/auth/login', sameOrigin, json({ limit: '4kb' }), async (req, res) => {
    const { email, password } = req.body ?? {}
    if (typeof email !== 'string' || email.length > 254 ||
        typeof password !== 'string' || !password.length || Buffer.byteLength(password) > 72) {
      return res.status(401).json({ error: { message: invalidCredentials } })
    }

    const account = await accounts.findByEmail(email.trim().toLowerCase())
    const correct = await bcrypt.compare(password, account?.password_hash ?? dummyHash)
    if (!account || !correct) {
      return res.status(401).json({ error: { message: invalidCredentials } })
    }

    const previous = readSession(req)
    if (previous) await accounts.revokeSession(previous.userId, previous.hash)

    const userId = String(account.id_usuario)
    const token = jwt.sign({}, secret, {
      ...jwtOptions, algorithm: 'HS256', subject: userId, jwtid: randomUUID(), expiresIn: ttl,
    })
    await accounts.createSession(userId, digest(token), new Date(jwt.decode(token).exp * 1000))
    res.cookie(cookieName, token, { ...cookieOptions, maxAge: ttl * 1000 })
    clearLegacyCookie(res)
    res.status(204).end()
  })

  async function requireSession(req, res, next) {
    const session = readSession(req)
    const profile = session && await accounts.findSession(session.userId, session.hash)
    if (!profile) {
      return res.status(401).json({ error: { message: 'Iniciá sesión para continuar.' } })
    }
    res.locals.session = { ...session, profile }
    next()
  }

  router.get('/auth/session', requireSession, (_req, res) => {
    res.json(res.locals.session.profile)
  })

  function clearLegacyCookie(res) {
    res.clearCookie(cookieName, { ...cookieOptions, path: '/api/auth' })
  }

  router.post('/auth/logout', sameOrigin, async (req, res) => {
    const session = readSession(req)
    if (session) await accounts.revokeSession(session.userId, session.hash)
    res.clearCookie(cookieName, cookieOptions)
    clearLegacyCookie(res)
    res.status(204).end()
  })

  router.use('/expedientes', createCasesRouter(cases, requireSession))
  if (pool) router.use('/juridico', createLegalRouter(pool, requireSession, sameOrigin))
  if (pool) router.use('/agentes', createAgentsRouter({ pool, providers, requireSession, sameOrigin }))
  if (providers) router.use('/integraciones', createIntegrationsRouter({ providers, requireSession, sameOrigin }))
  if (pool && providers) router.use('/automatizaciones', createAutomationRouter(pool, providers))

  return router
}
