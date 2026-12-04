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

export function createAuthController({ accounts, mailer, secret, ttl, secure, origin }) {
  const cookieOptions = { httpOnly: true, sameSite: 'strict', secure, path: '/api' }

  function clearLegacyCookie(res) {
    res.clearCookie(cookieName, { ...cookieOptions, path: '/api/auth' })
  }

  return {
    async login(req, res) {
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

      const previous = readSessionFromRequest(req, secret)
      if (previous) await accounts.revokeSession(previous.userId, previous.hash)

      const userId = String(account.id_usuario)
      const token = jwt.sign({}, secret, {
        ...jwtOptions, algorithm: 'HS256', subject: userId, jwtid: randomUUID(), expiresIn: ttl,
      })
      await accounts.createSession(userId, digestToken(token), new Date(jwt.decode(token).exp * 1000))
      res.cookie(cookieName, token, { ...cookieOptions, maxAge: ttl * 1000 })
      clearLegacyCookie(res)
      res.status(204).end()
    },

    session(_req, res) {
      res.json(res.locals.session.profile)
    },

    async logout(req, res) {
      const session = readSessionFromRequest(req, secret)
      if (session) await accounts.revokeSession(session.userId, session.hash)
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
        roles: account.roles,
        consentimientoVersion: GOVERNANCE_VERSION,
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
        const expiration = new Date(Date.now() + 15 * 60 * 1000)
        await accounts.createPasswordResetToken(user.id_usuario, digestToken(rawToken), expiration)
        const resetUrl = `${origin.replace(/\/$/, '')}/recuperar?token=${rawToken}`
        const result = await mailer.send({
          to: user.correo,
          subject: 'Recuperación de acceso · LexiNorma CR',
          text: `Hola ${user.nombre_completo},\n\nUsá este enlace dentro de los próximos 15 minutos para definir una nueva contraseña:\n${resetUrl}\n\nSi no solicitaste este cambio, ignorá este correo.`,
        })
        if (!result.sent) {
          return res.status(503).json({
            error: { message: 'No se pudo enviar el correo de recuperación. Intentá más tarde.' },
          })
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
