import { createHash } from 'node:crypto'
import jwt from 'jsonwebtoken'

export const cookieName = 'lexinorma_session'
export const jwtOptions = { issuer: 'lexinorma-cr', audience: 'lexinorma-web' }
export const digestToken = (token) => createHash('sha256').update(token).digest('hex')

export function createSameOrigin(origin) {
  return (req, res, next) => {
    if (req.get('origin') !== origin) {
      return res.status(403).json({ error: { message: 'Origen no autorizado.' } })
    }
    next()
  }
}

export function readSessionFromRequest(req, secret) {
  const token = req.cookies?.[cookieName]
  if (typeof token !== 'string') return null

  try {
    const claims = jwt.verify(token, secret, { ...jwtOptions, algorithms: ['HS256'] })
    if (typeof claims.sub === 'string' && /^\d+$/.test(claims.sub)) {
      return { userId: claims.sub, hash: digestToken(token), role: claims.rol, expiresAt: claims.exp }
    }
  } catch (error) {
    if (!(error instanceof jwt.JsonWebTokenError)) throw error
  }
  return null
}

export function createRequireSession(accounts, secret) {
  return async (req, res, next) => {
    const session = readSessionFromRequest(req, secret)
    const profile = session && await accounts.findSession(session.userId, session.hash)
    const assigned = profile?.roles ?? []
    const role = session?.role ?? (assigned.length === 1 ? assigned[0] : undefined)
    if (!assigned.includes(role)) {
      return res.status(401).json({ error: { message: 'Iniciá sesión para continuar.' } })
    }
    res.locals.session = {
      ...session,
      profile: { ...profile, roles: [role], ...(assigned.length > 1 ? { availableRoles: assigned } : {}) },
    }
    next()
  }
}

export function requireRoles(roles) {
  return (_req, res, next) => {
    const { userId, profile } = res.locals.session
    const role = roles.find(candidate => profile.roles.includes(candidate))
    if (!role) {
      return res.status(403).json({ error: { message: 'Acceso restringido.' } })
    }
    res.locals.actor = { userId, role }
    next()
  }
}
