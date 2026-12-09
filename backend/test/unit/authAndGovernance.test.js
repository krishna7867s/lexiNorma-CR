import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import http from 'node:http'
import { PassThrough } from 'node:stream'
import test from 'node:test'
import bcrypt from 'bcryptjs'
import { createApp } from '../../src/app.js'
import { createApiRouter } from '../../src/routes/auth.js'

function invokeApp(app, { method = 'GET', path = '/', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const socket = new PassThrough()
    socket.remoteAddress = '127.0.0.1'
    const req = new http.IncomingMessage(socket)
    req.method = method
    req.url = path
    const rawHeaders = { host: '127.0.0.1:3000' }
    for (const [key, value] of Object.entries(headers)) {
      rawHeaders[key.toLowerCase()] = value
    }
    const payload = body === undefined ? null : Buffer.from(JSON.stringify(body), 'utf8')
    if (payload) {
      rawHeaders['content-type'] = 'application/json'
      rawHeaders['content-length'] = String(payload.length)
    }
    req.headers = rawHeaders

    const res = new http.ServerResponse(req)
    const chunks = []
    res.assignSocket(new EventEmitter())
    res.write = (chunk) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
      return true
    }
    res.end = (chunk) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
      const text = Buffer.concat(chunks).toString('utf8')
      const setCookie = res.getHeader('set-cookie')
      resolve({
        status: res.statusCode,
        headers: {
          ...res.getHeaders(),
          'set-cookie': Array.isArray(setCookie) ? setCookie.join('; ') : setCookie,
        },
        text,
        json: () => (text ? JSON.parse(text) : null),
      })
      return res
    }

    app.handle(req, res, reject)
    if (payload) req.push(payload)
    req.push(null)
  })
}

async function createTestApp({ mailerSent = true, mailerConfigured = true } = {}) {
  const passwordHash = await bcrypt.hash('ClavePrueba12345', 10)
  const state = {
    users: new Map([[
      '1',
      { id_usuario: '1', nombre_completo: 'María Prueba', correo: 'maria@example.com', password_hash: passwordHash, estado: 'activo', roles: ['Cliente'] },
    ]]),
    sessions: new Map(),
    resetTokens: new Map(),
    consents: [],
    deletions: [],
    emails: [],
  }

  const accounts = {
    async recordLoginAttempt(_userId, _hash, correct) { return correct },
    async assignedRoles(userId) { return state.users.get(String(userId))?.roles ?? [] },
    async findByEmail(email) {
      for (const user of state.users.values()) {
        if (user.correo === email && user.estado === 'activo') return user
      }
      return null
    },
    async findActiveUserByEmail(email) {
      return this.findByEmail(email)
    },
    async findCredentialsById(userId) {
      return state.users.get(String(userId)) ?? null
    },
    async createSession(userId, hash, expiration) {
      state.sessions.set(hash, { userId: String(userId), exp: expiration, used: false })
    },
    async findSession(userId, hash) {
      const s = state.sessions.get(hash)
      const u = state.users.get(String(userId))
      if (!s || s.used || s.userId !== String(userId) || !u || u.estado !== 'activo') return null
      return { name: u.nombre_completo, roles: u.roles }
    },
    async revokeSession(_userId, hash) {
      const s = state.sessions.get(hash)
      if (s) s.used = true
    },
    async registerClient({ name, email, passwordHash: hash, privacyVersion, termsVersion }) {
      const id = String(state.users.size + 1)
      state.users.set(id, { id_usuario: id, nombre_completo: name, correo: email, password_hash: hash, estado: 'activo', roles: ['Cliente'] })
      state.consents.push({ id, privacyVersion, termsVersion })
      return { id, name, roles: ['Cliente'] }
    },
    async createPasswordResetToken(userId, hash, expiration) {
      state.resetTokens.set(hash, { userId: String(userId), expiration, used: false })
    },
    async consumePasswordResetToken(hash, newHash) {
      const record = state.resetTokens.get(hash)
      if (!record || record.used) throw Object.assign(new Error('Token inválido'), { status: 400 })
      record.used = true
      state.users.get(record.userId).password_hash = newHash
      for (const s of state.sessions.values()) {
        if (s.userId === record.userId) s.used = true
      }
      return true
    },
    async getGovernanceProfile(userId) {
      const u = state.users.get(String(userId))
      if (!u) return null
      return { id: u.id_usuario, name: u.nombre_completo, email: u.correo, estado: u.estado, consents: state.consents, deletionRequests: state.deletions }
    },
    async deactivateAccount({ userId, reason, retentionDetail }) {
      const u = state.users.get(String(userId))
      u.estado = 'inactivo'
      u.correo = `anonimizada-${userId}@lexinorma.invalid`
      for (const s of state.sessions.values()) {
        if (s.userId === String(userId)) s.used = true
      }
      const req = { id: '50', estado: 'resuelta', reason, retentionDetail }
      state.deletions.push(req)
      return req
    },
  }

  const mailer = {
    isConfigured: () => mailerConfigured,
    async send(payload) {
      state.emails.push(payload)
      return mailerSent ? { sent: true, provider: 'resend' } : { sent: false, reason: 'error' }
    },
  }

  const origin = 'http://127.0.0.1:5173'
  const app = createApp(createApiRouter({
    accounts,
    cases: { listForClient: async () => [], findForClient: async () => null, findDocumentForClient: async () => null },
    secret: '0123456789abcdef0123456789abcdef',
    ttl: 3600,
    secure: false,
    origin,
    mailer,
  }))
  return { app, origin, state }
}

test('Flujos de registro, recuperación de contraseña, documentos Ley 8968 y baja de cuenta', async () => {
  const { app, origin, state } = await createTestApp()
  const req = (path, { method = 'GET', body, cookie } = {}) => invokeApp(app, {
    method,
    path,
    headers: {
      Origin: origin,
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body,
  })

  const docsRes = await req('/api/gobernanza/documentos')
  assert.equal(docsRes.status, 200)
  const docs = docsRes.json()
  assert.ok(docs.privacyPolicy.sections.length >= 4)
  assert.ok(docs.termsAndConditions.sections.length >= 3)

  const badReg = await req('/api/auth/register', {
    method: 'POST',
    body: { nombre_completo: 'Nuevo', correo: 'nuevo@example.com', password: 'PasswordLarga123', acepta_privacidad: true, acepta_terminos: false },
  })
  assert.equal(badReg.status, 400)

  const okReg = await req('/api/auth/register', {
    method: 'POST',
    body: {
      nombre_completo: 'Nuevo Cliente', correo: 'nuevo@example.com', password: 'PasswordLarga123',
      role: 'Administrador', acepta_privacidad: true, acepta_terminos: true,
    },
  })
  assert.equal(okReg.status, 201)
  assert.deepEqual(okReg.json().roles, ['Cliente'])

  const forgotRes = await req('/api/auth/forgot-password', {
    method: 'POST',
    body: { correo: 'nuevo@example.com' },
  })
  assert.equal(forgotRes.status, 202)
  assert.equal(forgotRes.text.includes('token='), false)
  assert.equal(state.emails.length, 1)
  const tokenMatch = state.emails[0].text.match(/token=([a-f0-9]+)/)
  assert.ok(tokenMatch)

  const resetRes = await req('/api/auth/reset-password', {
    method: 'POST',
    body: { token: tokenMatch[1], password: 'NuevaPasswordLarga123' },
  })
  assert.equal(resetRes.status, 200)

  const loginRes = await req('/api/auth/login', {
    method: 'POST',
    body: { email: 'nuevo@example.com', password: 'NuevaPasswordLarga123' },
  })
  assert.equal(loginRes.status, 204)
  const cookie = loginRes.headers['set-cookie'].split(';')[0]

  const badDel = await req('/api/cuenta/baja', {
    method: 'POST',
    cookie,
    body: { password: 'incorrecta', confirmar: true },
  })
  assert.equal(badDel.status, 401)

  const okDel = await req('/api/cuenta/baja', {
    method: 'POST',
    cookie,
    body: { password: 'NuevaPasswordLarga123', confirmar: true, motivo: 'Ya no uso el servicio' },
  })
  assert.equal(okDel.status, 200)
  assert.equal(okDel.json().notificacion.status, 'enviada')
  assert.equal((await req('/api/auth/session', { cookie })).status, 401)
})

test('forgot-password responde 503 honesto si no hay servicio de correo configurado', async () => {
  const { app, origin } = await createTestApp({ mailerConfigured: false })
  const res = await invokeApp(app, {
    method: 'POST',
    path: '/api/auth/forgot-password',
    headers: { Origin: origin },
    body: { correo: 'maria@example.com' },
  })
  assert.equal(res.status, 503)
})

test('Recuperación limita el correo normalizado y oculta los fallos del proveedor', async () => {
  const { app, origin, state } = await createTestApp({ mailerSent: false })
  const request = correo => invokeApp(app, {
    method: 'POST',
    path: '/api/auth/forgot-password',
    headers: { Origin: origin },
    body: { correo },
  })

  const unknown = await request('ausente@example.com')
  for (const correo of ['maria@example.com', 'MARIA@example.com', ' maria@example.com ']) {
    const response = await request(correo)
    assert.equal(response.status, 202)
    assert.deepEqual(response.json(), unknown.json())
  }
  assert.equal(unknown.status, 202)
  assert.equal(state.emails.length, 3)
  assert.match(state.emails[0].text, /30 minutos/)

  const blocked = await request('maria@example.com')
  assert.equal(blocked.status, 429)
  assert.ok(Number(blocked.headers['retry-after']) > 0)
  assert.equal(state.emails.length, 3)
})

test('El límite de acceso por IP no se reinicia al cambiar el correo', async () => {
  const { app, origin } = await createTestApp()
  const max = Number(process.env.LOGIN_RATE_LIMIT_MAX ?? 10)
  const login = index => invokeApp(app, {
    method: 'POST',
    path: '/api/auth/login',
    headers: { Origin: origin },
    body: { email: `usuario${index}@example.com`, password: '' },
  })
  for (let index = 0; index < max; index++) {
    assert.equal((await login(index)).status, 401)
  }
  assert.equal((await login(max)).status, 429)
})

test('El límite general de la API devuelve 429 después de 100 peticiones', async () => {
  const { app } = await createTestApp()
  for (let index = 0; index < 100; index++) {
    assert.equal((await invokeApp(app, { path: '/api/gobernanza/documentos' })).status, 200)
  }
  const blocked = await invokeApp(app, { path: '/api/gobernanza/documentos' })
  assert.equal(blocked.status, 429)
  assert.ok(Number(blocked.headers['retry-after']) > 0)
})
