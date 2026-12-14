import assert from 'node:assert/strict'
import test from 'node:test'
import { randomUUID } from 'node:crypto'
import { check, invoice, login } from './part5Http.js'

test('5A · seis agentes, confirmaciones y alcance por rol en Express', async () => {
  const [client, staff, auditor, admin] = await Promise.all(
    ['cliente', 'colaborador5', 'auditor5', 'admin5'].map(login),
  )
  const own = '/DEMO-001'
  await check('expedientes' + own, 200, { cookie: client })
  await check('expedientes/DEMO-002', 404, { cookie: client })
  await check('expedientes/DEMO-002/documentos/4', 404, { cookie: client })
  await check('agentes', 401)
  const expected = [
    [client, ['consultas']],
    [staff, ['facturas', 'conversion', 'consultas', 'privacidad', 'comunicados']],
    [auditor, ['conversion', 'reportes', 'privacidad']],
    [admin, ['facturas', 'conversion', 'consultas', 'reportes', 'privacidad', 'comunicados']],
  ]
  for (const [cookie, ids] of expected) {
    const entries = await check('agentes', 200, { cookie })
    assert.deepEqual(entries.map(item => item.id), ids)
    for (const agent of expected[3][1].filter(item => !ids.includes(item))) {
      await check('agentes/' + agent, 403, { cookie, body: {} })
    }
  }

  const act = (path, body, cookie = staff, status = 200) => check('agentes/' + path, status, { cookie, body })
  const bill = invoice('TEST-5A-' + randomUUID())
  await act('facturas', { ...bill, expediente: 'DEMO-002' }, staff, 404)
  await act('facturas', { ...bill, total: '112.00' }, staff, 400)
  const draft = await act('facturas', bill)
  assert.equal(draft.estado, 'borrador')
  assert.equal(draft.total, '113.00')
  assert.equal(draft.tasa, '510.7500')
  assert.equal(draft.fecha_tasa, '2026-06-01')
  assert.equal(draft.total_crc, '57714.75')
  await act('facturas', bill, staff, 409)
  const confirm = { expediente: 'DEMO-001', id: draft.id }
  await act('facturas/confirmar', confirm, staff, 400)
  await act('facturas/confirmar', { ...confirm, confirmar: true, comentario: 'Revisión completa.' }, admin, 403)
  const list = cookie => check('agentes/facturas' + own, 200, { cookie })
  assert.ok(!(await list(client)).some(item => item.id === draft.id))
  await act('facturas/confirmar', { ...confirm, confirmar: true, comentario: 'Importes y comprobante revisados.' })
  assert.ok((await list(client)).some(item => item.id === draft.id))
  await check('agentes/facturas/DEMO-002', 404, { cookie: client })

  const conversion = { fecha: bill.fecha, operacion: 'venta', monto: bill.total }
  assert.equal((await act('conversion', conversion, auditor)).crc, draft.total_crc)
  await act('conversion', { ...conversion, fecha: '2026-02-30' }, auditor, 400)

  const input = { expediente: 'DEMO-001', asunto: 'Factura urgente', mensaje: 'Mensaje ficticio de prueba' }
  await act('consultas', { ...input, expediente: 'DEMO-002' }, client, 404)
  const ticket = await act('consultas', input, client)
  assert.equal(ticket.estado, 'nuevo')
  const tickets = cookie => check('agentes/consultas' + own, 200, { cookie })
  assert.ok(!('respuesta_sugerida_ia' in (await tickets(client)).find(item => item.id === ticket.id)))
  const internal = (await tickets(staff)).find(item => item.id === ticket.id)
  assert.equal(internal.prioridad, 'alta')
  assert.equal(internal.categoria, 'facturacion')
  const reply = { id: ticket.id, expediente: input.expediente, respuesta: 'Respuesta ficticia revisada' }
  await act('consultas/estado', { id: ticket.id, expediente: input.expediente, accion: 'iniciar' })
  await act('consultas/responder', reply, staff, 400)
  await act('consultas/responder', { ...reply, confirmar: true }, client, 403)
  await act('consultas/responder', { ...reply, confirmar: true })
  const published = (await tickets(client)).find(item => item.id === ticket.id)
  assert.equal(published.estado, 'respondido')
  assert.equal(published.respuesta_enviada, reply.respuesta)
  await check('agentes/consultas/DEMO-002', 404, { cookie: staff })

  const report = await act('reportes', { desde: bill.fecha, hasta: bill.fecha }, auditor)
  assert.ok(report.facturas_confirmadas >= 1)
  assert.ok(Number(report.total_confirmado_crc) >= Number(draft.total_crc))
  await act('reportes', { desde: bill.fecha, hasta: '2026-01-01' }, auditor, 400)
  const privacy = await act('privacidad', { formulario: 'Formulario ficticio: identificación y salario' })
  assert.deepEqual(privacy.hallazgos.map(item => item.campo), ['Identificación', 'Ingresos'])
  assert.ok(privacy.referencias.length)
  await act('privacidad', { formulario: '' }, staff, 400)
  const announcement = await act('comunicados', { tema: 'Comunicado ficticio', audiencia: 'equipo de prueba' })
  assert.equal(announcement.estado, 'borrador')
  await act('comunicados/guardar', { id: announcement.id, texto: 'Edición de prueba' }, admin, 409)
  assert.equal((await act('comunicados/guardar', { id: announcement.id, texto: 'Edición de prueba' })).estado, 'borrador')
  assert.equal((await act('comunicados/guardar', {
    id: announcement.id, texto: 'Versión aprobada', confirmar: true, comentario: 'Texto revisado.',
  })).estado, 'aprobado')
  await act('comunicados/guardar', { id: announcement.id, texto: 'Edición posterior' }, staff, 409)
  const log = await check('agentes/bitacora?estado=error', 200, { cookie: auditor })
  assert.ok(log.some(item => item.agente === 'comunicados'))
  assert.ok(!JSON.stringify(log).includes('Edición posterior'))
  await check('agentes/bitacora', 403, { cookie: staff })
})
