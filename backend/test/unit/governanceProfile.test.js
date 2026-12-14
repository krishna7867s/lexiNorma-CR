import assert from 'node:assert/strict'
import test from 'node:test'
import { createGovernanceController } from '../../src/controllers/governanceController.js'

test('updateProfile guarda nombre y teléfono del usuario de la sesión', async () => {
  let saved
  const controller = createGovernanceController({
    accounts: {
      async updateContactProfile(userId, profile) {
        saved = { userId, ...profile }
        return { id: userId, name: profile.name, phone: profile.phone }
      },
    },
  })
  const res = {
    locals: { session: { userId: '42' } },
    json(body) { this.body = body; return this },
  }

  await controller.updateProfile({ body: { name: '  María Demo  ', phone: '  +506 8888-1111  ' } }, res)

  assert.deepEqual(saved, { userId: '42', name: 'María Demo', phone: '+506 8888-1111' })
  assert.deepEqual(res.body, { id: '42', name: 'María Demo', phone: '+506 8888-1111' })
})

test('updateProfile rechaza teléfonos inválidos sin escribir en la cuenta', async () => {
  let writes = 0
  const controller = createGovernanceController({
    accounts: { async updateContactProfile() { writes += 1 } },
  })
  const res = { locals: { session: { userId: '42' } } }

  await assert.rejects(
    controller.updateProfile({ body: { name: 'María Demo', phone: '555-CALL-NOW' } }, res),
    error => error.status === 400,
  )
  assert.equal(writes, 0)
})
