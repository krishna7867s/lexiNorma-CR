import { randomBytes, randomUUID } from 'node:crypto'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import {
  cookieName,
  digestToken,
  jwtOptions,
  readSessionFromRequest,
} from '../middlewares/authMiddleware.js'
import { GOVERNANCE_VERSION } from '../services/governanceDocs.js'

const invalidCredentials = 'Correo o contraseña incorrectos.'
const dummyHash = bcrypt.hashSync(randomUUID(), 12)

export function createAuthController({ accounts, mailer, secret, ttl, secure, origin, audit = async () => {} }) {
  const cookieOptions = { httpOnly: true, sameSite: 'strict', secure, path: '/api' }

  function clearLegacyCookie(res) {
    res.clearCookie(cookieName, { ...cookieOptions, path: '/api/auth' })
  }

  function issueToken(userId, role, expiresAt) {
    return jwt.sign({ rol: role, exp: expiresAt }, secret, {
      ...jwtOptions, algorithm: 'HS256', subject: userId, jwtid: randomUUID(),
    })
  }

  function writeCookie(res, token, expiresAt) {
    res.cookie(cookieName, token, { ...cookieOptions, expires: new Date(expiresAt * 1000) })
    clearLegacyCookie(res)
  }

  return {
    async login(req, res) {
      const { email, password } = req.body ?? {}
      const logFailure = actor => audit({ actor, action: 'acceso_fallido', resource: 'sesion', ip: req.ip })
      if (typeof email !== 'string' || email.length > 254 ||
          typeof password !== 'string' || !password.length || Buffer.byteLength(password) > 72) {
        await logFailure()
        return res.status(401).json({ error: { message: invalidCredentials } })
      }

      const account = await accounts.findByEmail(email.trim().toLowerCase())
      const correct = await bcrypt.compare(password, account?.password_hash ?? dummyHash)
      if (!account || !await accounts.recordLoginAttempt(account.id_usuario, account.password_hash, correct)) {
        await logFailure(account?.id_usuario)
        return res.status(401).json({ error: { message: invalidCredentials } })
      }

      const userId = String(account.id_usuario)
      const assigned = await accounts.assignedRoles(userId)
      const requested = req.body?.rol
      if (assigned.length > 1 && requested === undefined) {
        return res.json({ roles: assigned })
      }
      const role = requested ?? assigned[0]
      if (!assigned.includes(role)) {
        return res.status(403).json({ error: { message: 'El rol solicitado no está disponible.' } })
      }

      const previous = readSessionFromRequest(req, secret)
      if (previous) await accounts.revokeSession(previous.userId, previous.hash)

      const expiresAt = Math.floor(Date.now() / 1000) + ttl
      const token = issueToken(userId, role, expiresAt)
      await audit({ actor: userId, action: 'inicio_sesion', resource: 'sesion', ip: req.ip })
      await accounts.createSession(userId, digestToken(token), new Date(expiresAt * 1000))
      writeCookie(res, token, expiresAt)
      res.status(204).end()
    },

    session(_req, res) {
      res.json(res.locals.session.profile)
    },

    async changeRole(req, res) {
      const { userId, hash, expiresAt, profile } = res.locals.session
      const requested = req.body?.rol
      const [previousRole] = profile.roles
      if (requested === previousRole) return res.status(204).end()
      if (!profile.availableRoles?.includes(requested)) {
        return res.status(403).json({ error: { message: 'El rol solicitado no está disponible.' } })
      }

      const token = issueToken(userId, requested, expiresAt)
      const rotated = await accounts.rotateSessionRole({
        userId, oldHash: hash, newHash: digestToken(token), expiration: new Date(expiresAt * 1000),
        previousRole, role: requested, ip: req.ip,
      })
      if (!rotated) {
        return res.status(409).json({ error: { message: 'La sesión cambió. Recargá el panel e intentá nuevamente.' } })
      }
      writeCookie(res, token, expiresAt)
      res.status(204).end()
    },

    async logout(req, res) {
      const session = readSessionFromRequest(req, secret)
      if (session) {
        const revoked = await accounts.revokeSession(session.userId, session.hash)
        if (revoked) await audit({ actor: session.userId, action: 'cierre_sesion', resource: 'sesion', ip: req.ip })
      }
      res.clearCookie(cookieName, cookieOptions)
      clearLegacyCookie(res)
      res.status(204).end()
    },

    async register(req, res) {
      const { name, email, password } = req.validatedBody
      const passwordHash = await bcrypt.hash(password, 12)
      const account = await accounts.registerClient({
        name,
        email,
        passwordHash,
        privacyVersion: GOVERNANCE_VERSION,
        termsVersion: GOVERNANCE_VERSION,
      })
      res.status(201).json({
        name: account.name,
        status: account.status,
        consentimientoVersion: GOVERNANCE_VERSION,
        message: 'Solicitud recibida. Administración debe aprobar la cuenta antes de que podás ingresar.',
      })
    },

    async forgotPassword(req, res) {
      if (!mailer?.isConfigured()) {
        return res.status(503).json({
          error: { message: 'El envío de correos de recuperación no está configurado en este entorno.' },
        })
      }

      const { email } = req.validatedBody
      const user = await accounts.findActiveUserByEmail(email)
      if (user) {
        const rawToken = randomBytes(32).toString('hex')
        const expiration = new Date(Date.now() + 30 * 60 * 1000)
        await accounts.createPasswordResetToken(user.id_usuario, digestToken(rawToken), expiration)
        const resetUrl = `${origin.replace(/\/$/, '')}/recuperar?token=${rawToken}`
        const result = await mailer.send({
          to: user.correo,
          subject: 'Recuperación de acceso · LexiNorma CR',
          text: `Hola ${user.nombre_completo},\n\nUsá este enlace dentro de los próximos 30 minutos para definir una nueva contraseña:\n${resetUrl}\n\nSi no solicitaste este cambio, ignorá este correo.`,
        })
        if (!result.sent) {
          console.warn('Falló el envío de un correo de recuperación.')
        }
      }

      res.status(202).json({
        message: 'Si el correo corresponde a una cuenta activa, recibirás instrucciones de recuperación.',
      })
    },

    async resetPassword(req, res) {
      const { token, password } = req.validatedBody
      const passwordHash = await bcrypt.hash(password, 12)
      await accounts.consumePasswordResetToken(digestToken(token), passwordHash)
      res.json({ message: 'Contraseña actualizada. Iniciá sesión con tus nuevas credenciales.' })
    },
  }
}
