import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import http from 'node:http'
import { PassThrough } from 'node:stream'
import test from 'node:test'
import { createApp } from '../../src/app.js'

function invoke(app, path) {
  return new Promise((resolve, reject) => {
    const req = new http.IncomingMessage(new PassThrough())
    req.method = 'GET'
    req.url = path
    req.headers = { host: '127.0.0.1' }
    req.socket.remoteAddress = '127.0.0.1'
    const res = new http.ServerResponse(req)
    const chunks = []
    res.assignSocket(new EventEmitter())
    res.write = chunk => { if (chunk) chunks.push(Buffer.from(chunk)); return true }
    res.end = chunk => {
      if (chunk) chunks.push(Buffer.from(chunk))
      const body = Buffer.concat(chunks).toString('utf8')
      resolve({ status: res.statusCode, headers: res.getHeaders(), body: JSON.parse(body) })
      return res
    }
    app.handle(req, res, reject)
    req.push(null)
  })
}

test('health distingue liveness de readiness y no expone detalles de PostgreSQL', async () => {
  let checks = 0
  const app = createApp(null, { readinessCheck: async () => { checks += 1 } })

  const live = await invoke(app, '/api/health')
  assert.equal(live.status, 200)
  assert.deepEqual(live.body, { status: 'ok' })
  assert.equal(live.headers['cache-control'], 'no-store')
  assert.equal(checks, 0)

  const ready = await invoke(app, '/api/health/ready')
  assert.equal(ready.status, 200)
  assert.deepEqual(ready.body, { status: 'ready', dependencies: { database: 'ok' } })
  assert.equal(checks, 1)
})

test('readiness responde 503 si PostgreSQL no está configurado o no responde', async () => {
  const missing = await invoke(createApp(null), '/api/health/ready')
  assert.equal(missing.status, 503)
  assert.deepEqual(missing.body, { status: 'unavailable', dependencies: { database: 'not_configured' } })

  const failed = await invoke(createApp(null, {
    readinessCheck: async () => { throw new Error('detalle sensible que no debe salir') },
  }), '/api/health/ready')
  assert.equal(failed.status, 503)
  assert.deepEqual(failed.body, { status: 'unavailable', dependencies: { database: 'unavailable' } })
  assert.doesNotMatch(JSON.stringify(failed.body), /detalle sensible/)
})
