import assert from 'node:assert/strict'
import test from 'node:test'
import { randomUUID } from 'node:crypto'
import { check, invoice, login, request } from './part5Http.js'

test('5C · credenciales separadas y reintentos concurrentes', async () => {
  const invoiceToken = process.env.N8N_INVOICE_TOKEN
  const exchangeToken = process.env.N8N_EXCHANGE_TOKEN
  const removalToken = process.env.N8N_REMOVAL_TOKEN
  const removalId = process.env.TEST_BAJA_CONFIRMADA
  const unconfirmed = process.env.TEST_BAJA_PENDIENTE
  assert.ok(invoiceToken && exchangeToken && removalToken && removalId && unconfirmed, 'Configurá credenciales y folios de prueba.')
  const invoke = (path, body, token, expected = 200, cookie) =>
    check('automatizaciones/' + path, expected, { body, token, cookie })

  const body = invoice('N8N-DEMO-TEST-' + randomUUID())
  await invoke('facturas', body, undefined, 401, await login('cliente'))
  await invoke('facturas', { ...body, expediente: 'DEMO-002' }, invoiceToken, 400)
  const bills = await Promise.all(Array.from({ length: 2 }, () => invoke('facturas', body, invoiceToken)))
  assert.equal(bills[0].id, bills[1].id)
  assert.equal(bills.filter(item => item.creado).length, 1)
  assert.equal(bills.filter(item => item.aviso_registrado).length, 1)
  assert.match(bills[0].destinatario_simulado, /@lexinorma\.example$/)
  await invoke('facturas', { ...body, subtotal: '101.00', total: '114.00' }, invoiceToken, 409)

  await invoke('tipo-cambio', {}, invoiceToken, 401)
  const rates = await Promise.all(Array.from({ length: 2 }, () => invoke('tipo-cambio', {}, exchangeToken)))
  assert.equal(rates[0].fecha, rates[1].fecha)
  assert.equal(rates[0].compra, rates[1].compra)
  assert.equal(rates[0].fuente, 'Hacienda simulado')
  assert.ok(rates.filter(item => item.creada).length <= 1)
  assert.equal((await invoke('tipo-cambio', {}, exchangeToken)).creada, false)

  await invoke('bajas', { id: removalId }, exchangeToken, 401)
  await invoke('bajas', { id: unconfirmed }, removalToken, 409)
  const preLogin = await request('auth/login', { body: {
    email: `baja5-confirmada${process.env.DEMO_BAJA_SERIE ? '-' + process.env.DEMO_BAJA_SERIE : ''}@lexinorma.example`,
    password: process.env.DEMO_STAFF_PASSWORD,
  } })
  assert.ok([204, 401].includes(preLogin.status))
  const cookie = preLogin.status === 204 ? preLogin.headers.get('set-cookie').split(';')[0] : null
  if (cookie) await check('auth/session', 200, { cookie })
  const removals = await Promise.all(Array.from({ length: 2 }, () => invoke('bajas', { id: removalId }, removalToken)))
  assert.ok(removals.every(item => item.id === removalId && item.estado === 'resuelta'))
  const firstRun = cookie ? 1 : 0
  assert.equal(removals.filter(item => item.resuelta_ahora).length, firstRun)
  assert.equal(removals.filter(item => item.aviso_registrado).length, firstRun)
  if (cookie) await check('auth/session', 401, { cookie })
  assert.equal((await invoke('bajas', { id: removalId }, removalToken)).aviso_registrado, false)
})
