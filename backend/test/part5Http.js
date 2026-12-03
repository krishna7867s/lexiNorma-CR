import assert from 'node:assert/strict'

const base = process.env.TEST_API_URL ?? 'http://127.0.0.1:3000'
const origin = process.env.APP_ORIGIN ?? 'http://127.0.0.1:5173'

export async function request(path, { body, cookie, token } = {}) {
  const headers = { Origin: origin }
  if (cookie) headers.Cookie = cookie
  if (token) headers.Authorization = `Bearer ${token}`
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  return fetch(new URL('/api/' + path, base), {
    method: body === undefined ? 'GET' : 'POST', headers, body: JSON.stringify(body),
  })
}

export async function check(path, expected, options) {
  const response = await request(path, options)
  const result = await response.json()
  assert.equal(response.status, expected, `${path}: ${JSON.stringify(result)}`)
  return result
}

export async function login(user) {
  const variable = user === 'cliente' ? 'TEST_DEMO_PASSWORD' : 'DEMO_STAFF_PASSWORD'
  const password = process.env[variable]
  assert.ok(password, `Configurá ${variable}.`)
  const response = await request('auth/login', { body: { email: user + '@lexinorma.example', password } })
  assert.equal(response.status, 204, user)
  return response.headers.get('set-cookie').split(';')[0]
}

export const invoice = number => ({
  expediente: 'DEMO-001', emisor: 'Proveedor ficticio LexiNorma', identificacion: '0000000000',
  numero: number, fecha: '2026-06-01', moneda: 'USD', subtotal: '100.00', impuestos: '13.00', total: '113.00',
})
