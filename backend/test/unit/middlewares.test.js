import assert from 'node:assert/strict'
import test from 'node:test'
import jwt from 'jsonwebtoken'
import { createRequireSession, createSameOrigin, digestToken, requireRoles } from '../../src/middlewares/authMiddleware.js'
import { createRateLimiter } from '../../src/middlewares/rateLimit.js'
import { securityHeaders } from '../../src/middlewares/securityHeaders.js'
import { handleError } from '../../src/middlewares/handleError.js'
import {
  validateAuditQuery,
  validateConversionBody,
  validateDeactivationBody,
  validateRegisterBody,
  validateReportBody,
} from '../../src/middlewares/validate.js'

function mockRes() {
  const res = {
    statusCode: 200,
    headers: {},
    body: null,
    locals: {},
    setHeader(k, v) { this.headers[k] = v },
    status(code) { this.statusCode = code; return this },
    json(payload) { this.body = payload; return this },
  }
  return res
}

test('handleError devuelve detalles de validación al importador, pero oculta errores internos', () => {
  const rejected = mockRes()
  handleError(Object.assign(new Error('Catálogo antiguo'), { status: 422, details: { normas: 20_000 } }), {}, rejected, () => {})
  assert.deepEqual(rejected.body.error, { message: 'Catálogo antiguo', details: { normas: 20_000 } })

  const internal = mockRes()
  handleError(Object.assign(new Error('private detail'), { status: 500, details: { secret: 'no' } }), {}, internal, () => {})
  assert.deepEqual(internal.body.error, { message: 'Error interno del servidor.' })
})

test('securityHeaders aplica cabeceras defensivas y HSTS solo con secure=true', () => {
  const resHttp = mockRes()
  let nextCalled = false
  securityHeaders({ secure: false })({}, resHttp, () => { nextCalled = true })
  assert.equal(nextCalled, true)
  assert.equal(resHttp.headers['X-Content-Type-Options'], 'nosniff')
  assert.equal(resHttp.headers['X-Frame-Options'], 'DENY')
  assert.equal(resHttp.headers['Strict-Transport-Security'], undefined)

  const resHttps = mockRes()
  securityHeaders({ secure: true })({}, resHttps, () => {})
  assert.match(resHttps.headers['Strict-Transport-Security'], /max-age=/)
})

test('createRateLimiter bloquea al superar el límite con 429 y Retry-After', () => {
  const limiter = createRateLimiter({ windowMs: 60000, max: 2, keyGenerator: () => 'ip:user' })
  for (let i = 0; i < 2; i++) {
    const res = mockRes()
    let passed = false
    limiter({}, res, () => { passed = true })
    assert.equal(passed, true)
  }
  const blocked = mockRes()
  let passed = false
  limiter({}, blocked, () => { passed = true })
  assert.equal(passed, false)
  assert.equal(blocked.statusCode, 429)
  assert.ok(blocked.headers['Retry-After'])
})

test('validate middlewares exigen consentimiento, contraseña segura y rangos válidos', () => {
  assert.throws(() => validateRegisterBody({
    nombre_completo: 'Ana Pérez',
    correo: 'ana@example.com',
    password: 'PasswordSegura123',
    acepta_privacidad: true,
    acepta_terminos: false,
  }), { status: 400 })

  const reg = validateRegisterBody({
    nombre_completo: 'Ana Pérez',
    correo: 'ANA@Example.com',
    password: 'PasswordSegura123',
    role: 'Administrador',
    acepta_privacidad: true,
    acepta_terminos: true,
  })
  assert.equal(reg.email, 'ana@example.com')
  assert.equal('role' in reg, false)

  assert.throws(() => validateDeactivationBody({ confirmar: false, password: 'x' }), { status: 400 })
  assert.throws(() => validateAuditQuery({ desde: '2026-07-02', hasta: '2026-07-01' }), { status: 400 })
  assert.throws(() => validateConversionBody({ operacion: 'otro', monto: '10.00', fecha: '2026-06-01' }), { status: 400 })
  assert.throws(() => validateReportBody({ desde: '2026-06-02', hasta: '2026-06-01' }), { status: 400 })
})

test('authMiddleware valida origen, sesión JWT revocable y roles en servidor', async () => {
  const sameOrigin = createSameOrigin('http://127.0.0.1:5173')
  const badOriginRes = mockRes()
  sameOrigin({ get: () => 'http://evil.example' }, badOriginRes, () => {})
  assert.equal(badOriginRes.statusCode, 403)

  const secret = '0123456789abcdef0123456789abcdef'
  const token = jwt.sign({}, secret, {
    issuer: 'lexinorma-cr', audience: 'lexinorma-web', algorithm: 'HS256', subject: '42', expiresIn: 60,
  })
  const expectedHash = digestToken(token)

  const requireSession = createRequireSession({
    async findSession(userId, hash) {
      return userId === '42' && hash === expectedHash ? { name: 'Usuario', roles: ['Auditor'] } : null
    },
  }, secret)

  const unauthRes = mockRes()
  await requireSession({ cookies: {} }, unauthRes, () => {})
  assert.equal(unauthRes.statusCode, 401)

  const okRes = mockRes()
  let nextOk = false
  await requireSession({ cookies: { lexinorma_session: token } }, okRes, () => { nextOk = true })
  assert.equal(nextOk, true)
  assert.deepEqual(okRes.locals.session.profile.roles, ['Auditor'])

  const forbiddenRes = mockRes()
  requireRoles(['Administrador'])({}, { ...okRes, status: forbiddenRes.status.bind(forbiddenRes), json: forbiddenRes.json.bind(forbiddenRes) }, () => {})
  assert.equal(forbiddenRes.statusCode, 403)

  let rolePassed = false
  requireRoles(['Auditor', 'Administrador'])({}, okRes, () => { rolePassed = true })
  assert.equal(rolePassed, true)
  assert.deepEqual(okRes.locals.actor, { userId: '42', role: 'Auditor' })
})
