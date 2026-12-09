import assert from 'node:assert/strict'
import test from 'node:test'
import { check, login, request } from './part5Http.js'

test('Bloque 4 · vigencia, cita exacta, abstención y alcance en Supabase', async () => {
  const [maria, staff] = await Promise.all([login('cliente'), login('colaborador5')])
  const question = '¿Cuántos días de preaviso exige el contrato vigente?'
  const current = { pregunta: question, fecha: '2026-07-01' }
  const previous = { pregunta: question, fecha: '2026-05-31' }
  const legal = (code, path) => `juridico/${code}/${path}`
  const ask = (body, cookie = maria, expected = 200, code = 'DEMO-001') =>
    check(legal(code, 'consulta'), expected, { body, cookie })

  const answer = await ask(current)
  assert.equal(answer.estado, 'respuesta_con_cita')
  assert.equal(answer.dias, 30)
  assert.match(answer.mensaje, /30 días/)
  assert.equal(answer.cita.version, 2)
  assert.equal(answer.cita.clausula, '4')
  const cite = `citas/${answer.cita.id}?fecha=`
  const exact = await check(legal('DEMO-001', cite + current.fecha), 200, { cookie: maria })
  assert.deepEqual(exact, answer.cita)
  assert.match(exact.texto, /preaviso de 30 días/)
  await check(legal('DEMO-001', cite + previous.fecha), 404, { cookie: maria })
  const historical = await ask(previous)
  assert.equal(historical.dias, 10)
  assert.equal(historical.cita.version, 1)

  const unknown = await ask({ ...current, pregunta: '¿Cuál es la penalidad por terminación anticipada?' })
  assert.equal(unknown.estado, 'evidencia_insuficiente')
  assert.equal(unknown.mensaje, 'Evidencia documental insuficiente.')
  assert.equal(unknown.cita, undefined)
  const beforeValidity = await ask({ ...current, fecha: '2025-12-31' })
  assert.equal(beforeValidity.estado, 'evidencia_insuficiente')

  await ask(current, maria, 404, 'DEMO-002')
  await check(legal('DEMO-002', cite + current.fecha), 404, { cookie: maria })
  await check(legal('DEMO-001', cite + current.fecha), 401)

  // Diego tries the exact known-good URL from María's response.
  const diegoLogin = await request('auth/login', { body: {
    email: 'diego@lexinorma.example',
    password: process.env.TEST_DIEGO_PASSWORD ?? process.env.TEST_DEMO_PASSWORD,
  } })
  assert.equal(diegoLogin.status, 204)
  const diego = diegoLogin.headers.get('set-cookie').split(';')[0]
  await ask(current, diego, 404)
  await check(legal('DEMO-001', cite + current.fecha), 404, { cookie: diego })

  const ownCase = await check('expedientes/DEMO-001', 200, { cookie: maria })
  const contract = ownCase.documents.find(item => item.title === answer.cita.documento && item.version === 2)
  assert.ok(contract)
  const documentPath = `expedientes/DEMO-001/documentos/${contract.id}`
  const detail = await check(documentPath, 200, { cookie: maria })
  assert.deepEqual(detail.history.map(({ version, validFrom, validUntil, clauseId }) =>
    [version, validFrom, validUntil, clauseId]), [
    [2, '2026-06-01', null, answer.cita.id],
    [1, '2026-01-01', '2026-05-31', historical.cita.id],
  ])
  for (const version of detail.history) {
    const source = await check(legal('DEMO-001', `citas/${version.clauseId}?fecha=${version.validFrom}`),
      200, { cookie: maria })
    assert.equal(source.version, version.version)
    assert.equal(source.clausula, '4')
  }
  const foreignCase = await check('expedientes/DEMO-002', 200, { cookie: diego })
  assert.ok(foreignCase.documents.length)
  await check(`expedientes/DEMO-002/documentos/${foreignCase.documents[0].id}`, 404, { cookie: maria })
  await check(documentPath, 404, { cookie: diego })

  const adenda = 'La adenda propone un preaviso de 10 días.'
  const comparison = { adenda, fecha: current.fecha }
  const detected = await check(legal('DEMO-001', 'contradicciones'), 200, { body: comparison, cookie: staff })
  assert.equal(detected.estado, 'pendiente_revision')
  assert.equal(detected.semaforo, 'rojo')
  assert.equal(detected.pasaje_adenda, adenda)
  assert.deepEqual(detected.cita, exact)
  assert.match(detected.sugerencia, /30 días/)
  await check(legal('DEMO-001', 'contradicciones'), 403, { body: comparison, cookie: maria })
  await check(legal('DEMO-002', 'contradicciones'), 404, { body: comparison, cookie: staff })
})
