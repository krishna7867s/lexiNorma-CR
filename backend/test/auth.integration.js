import assert from 'node:assert/strict'
import { setTimeout } from 'node:timers/promises'
import test from 'node:test'
import jwt from 'jsonwebtoken'

const base = process.env.TEST_API_URL ?? 'http://127.0.0.1:3000'
const origin = process.env.APP_ORIGIN ?? 'http://127.0.0.1:5173'
const credentials = { email: 'cliente@lexinorma.example', password: process.env.TEST_DEMO_PASSWORD }

function request(path, { method = 'GET', body, cookie } = {}) {
  const headers = { Origin: origin }
  if (cookie) headers.Cookie = cookie
  if (body) headers['Content-Type'] = 'application/json'
  return fetch(new URL(path, base), { method, headers, body: JSON.stringify(body) })
}

async function signIn() {
  const response = await request('/api/auth/login', { method: 'POST', body: credentials })
  assert.equal(response.status, 204)
  const setCookie = response.headers.get('set-cookie')
  assert.match(setCookie, /; HttpOnly/i)
  assert.match(setCookie, /; SameSite=Strict/i)
  return setCookie.split(';')[0]
}

test('El acceso protege expedientes propios y revoca sesiones cerradas o vencidas', async () => {
  assert.ok(credentials.password, 'Configurá TEST_DEMO_PASSWORD.')
  assert.equal((await request('/api/health')).status, 200)
  assert.equal((await request('/api/auth/session')).status, 401)

  const badCredentials = [
    { ...credentials, password: 'incorrecta' },
    { ...credentials, email: 'otra@lexinorma.example' },
  ]
  const messages = []
  for (const body of badCredentials) {
    const response = await request('/api/auth/login', { method: 'POST', body })
    assert.equal(response.status, 401)
    assert.equal(response.headers.get('set-cookie'), null)
    messages.push(await response.json())
  }
  assert.deepEqual(messages[0], messages[1])

  const cookie = await signIn()
  const session = await request('/api/auth/session', { cookie })
  assert.equal(session.status, 200)
  assert.deepEqual(await session.json(), { name: 'María Demo', roles: ['Cliente'] })
  assert.equal((await request('/api/auth/session', { cookie: cookie + 'x' })).status, 401)

  assert.equal((await request('/api/expedientes')).status, 401)
  const list = await request('/api/expedientes', { cookie })
  assert.equal(list.status, 200)
  const entries = await list.json()
  assert.ok(entries.some(({ code }) => code === 'DEMO-001'))
  assert.ok(!entries.some(({ code }) => code === 'DEMO-002'))

  const own = await request('/api/expedientes/DEMO-001', { cookie })
  assert.equal(own.status, 200)
  const ownCase = await own.json()
  assert.equal(ownCase.code, 'DEMO-001')
  const demoDocuments = ownCase.documents.filter(doc => doc.title === 'Protocolo ficticio de entrega de respaldos')
  assert.deepEqual(demoDocuments.map(doc => doc.version), [2, 1])
  assert.equal(demoDocuments[1].validUntil, '2026-05-31')

  const ownPath = `/api/expedientes/DEMO-001/documentos/${demoDocuments[0].id}`
  const ownDocument = await request(ownPath, { cookie })
  assert.equal(ownDocument.status, 200)
  const document = await ownDocument.json()
  assert.equal(document.validFrom, '2026-06-01')
  assert.deepEqual(document.sections.map(section => section.number), ['1', '2'])
  assert.match(document.sections[0].text, /quincenal/)
  assert.equal((await request(ownPath)).status, 401)

  const foreignId = process.env.TEST_DEMO_002_DOCUMENT_ID ?? '4'
  const unavailable = await request('/api/expedientes/DEMO-001/documentos/9223372036854775808', { cookie })
  assert.equal(unavailable.status, 404)
  const unavailableBody = await unavailable.json()
  for (const code of ['DEMO-001', 'DEMO-002']) {
    const response = await request(`/api/expedientes/${code}/documentos/${foreignId}`, { cookie })
    assert.equal(response.status, 404)
    assert.deepEqual(await response.json(), unavailableBody)
  }

  const other = await request('/api/expedientes/DEMO-002', { cookie })
  const missing = await request('/api/expedientes/DEMO-INEXISTENTE', { cookie })
  assert.equal(other.status, 404)
  assert.equal(missing.status, 404)
  assert.deepEqual(await other.json(), await missing.json())

  const logout = await request('/api/auth/logout', { method: 'POST', cookie })
  assert.equal(logout.status, 204)
  assert.match(logout.headers.get('set-cookie'), /lexinorma_session=;/)
  assert.equal((await request('/api/auth/session', { cookie })).status, 401)

  assert.equal((await request('/api/expedientes/DEMO-001', { cookie })).status, 401)

  const fresh = await signIn()
  assert.equal((await request('/api/auth/session', { cookie: fresh })).status, 200)
  const { exp } = jwt.decode(fresh.slice(fresh.indexOf('=') + 1))
  const remaining = exp * 1000 - Date.now()
  assert.ok(remaining <= 10000, 'Iniciá Express con SESSION_TTL_SECONDS entre 3 y 10 para esta prueba.')
  await setTimeout(Math.max(0, remaining) + 200)
  assert.equal((await request('/api/auth/session', { cookie: fresh })).status, 401)
})
