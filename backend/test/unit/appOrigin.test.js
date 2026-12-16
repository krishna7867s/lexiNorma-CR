import test from 'node:test'
import assert from 'node:assert/strict'
import { resolveAppOrigin } from '../../src/config/appOrigin.js'

test('uses the explicit app origin when configured', () => {
  assert.equal(resolveAppOrigin({
    APP_ORIGIN: 'https://lexinorma.example',
    RENDER_EXTERNAL_URL: 'https://lexinorma-cr.onrender.com',
  }), 'https://lexinorma.example')
})

test('uses Render public URL when APP_ORIGIN is not configured', () => {
  assert.equal(resolveAppOrigin({
    APP_ORIGIN: '',
    RENDER_EXTERNAL_URL: 'https://lexinorma-cr.onrender.com',
  }), 'https://lexinorma-cr.onrender.com')
})

test('keeps the local Vite origin as the development default', () => {
  assert.equal(resolveAppOrigin({}), 'http://127.0.0.1:5173')
})
