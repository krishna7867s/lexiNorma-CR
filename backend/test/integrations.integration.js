import assert from 'node:assert/strict'
import test from 'node:test'
import { randomUUID } from 'node:crypto'
import { check, invoice, login } from './part5Http.js'

test('5B · proveedores simulados, fallback y factura pendiente', async () => {
  const [admin, client, staff] = await Promise.all(['admin5', 'cliente', 'colaborador5'].map(login))
  const query = (path, body, cookie, status = 200) => check('integraciones/' + path, status, { body, cookie })
  const clientRate = await query('tipo-cambio', {}, client)
  assert.equal(clientRate.compra, '500.2500')
  const rate = await query('tipo-cambio', {}, staff)
  assert.match(rate.fecha, /^\d{4}-\d{2}-\d{2}$/)
  assert.equal(rate.fuente, 'Hacienda simulado')
  assert.equal(rate.compra, '500.2500')
  assert.equal(rate.venta, '510.7500')
  assert.equal(rate.desactualizada, process.env.LEXI_SIMULATE_EXCHANGE_FAILURE === 'true')
  if (rate.desactualizada) assert.match(rate.aviso, /última lectura/)
  await query('hacienda', { identificacion: 'ABC' }, admin, 400)
  await query('hacienda', { identificacion: '0000000000' }, client, 403)
  assert.equal((await query('hacienda', { identificacion: '0000000000', tipo_identificacion: 'juridica' }, staff)).estado, 'encontrado')
  for (const [identificacion, expected, http] of [
    ['0000000000', 'encontrado', 200], ['0000000001', 'no_encontrado', 200], ['0000000002', 'error_proveedor', 503],
  ]) {
    const result = await query('hacienda', { identificacion }, admin, http)
    assert.equal(result.estado, expected)
    assert.equal(result.fuente, 'Hacienda simulada')
    assert.ok(result.fecha_consulta)
  }
  const bill = { ...invoice('TEST-5B-' + randomUUID()), identificacion: '0000000002' }
  const pending = await check('agentes/facturas', 200, { cookie: staff, body: bill })
  assert.equal(pending.validacion, 'error_proveedor')
  assert.equal(pending.fuente_validacion, 'Hacienda simulada')
  assert.equal(pending.estado, 'pendiente_revision')
  await check('agentes/facturas/confirmar', 409, {
    cookie: staff, body: { expediente: bill.expediente, id: pending.id, confirmar: true, comentario: 'Revisión de proveedor fallida.' },
  })
})
