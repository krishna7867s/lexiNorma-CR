import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test from 'node:test'
import { createAiClient, maskPersonalData } from '../../src/services/aiClient.js'
import { createMailer } from '../../src/services/mailer.js'
import { createProviders } from '../../src/services/providers.js'

test('maskPersonalData enmascara cédulas, correos, teléfonos e IBAN antes de enviar a IA', () => {
  const { masked, redactions } = maskPersonalData(
    'Cliente con cédula 112340567, correo persona@ejemplo.cr, tel 8888-9999 e IBAN CR12015201001026284066.',
  )
  assert.equal(redactions, 4)
  assert.match(masked, /\[IDENTIFICACION\]/)
  assert.match(masked, /\[CORREO\]/)
  assert.match(masked, /\[TELEFONO\]/)
  assert.match(masked, /\[CUENTA_IBAN\]/)
  assert.equal(masked.includes('112340567'), false)
  assert.equal(masked.includes('persona@ejemplo.cr'), false)
})

test('createAiClient enmascara PII y soporta Gemini, OpenAI y fallback sin clave', async () => {
  const local = createAiClient({ env: {} })
  assert.equal(local.isConfigured(), false)
  assert.equal(await local.generateText({ systemPrompt: 'a', userPrompt: 'b' }), null)

  let capturedBody = null
  const gemini = createAiClient({
    env: { GEMINI_API_KEY: 'fake-key' },
    request: async (_url, options) => {
      capturedBody = JSON.parse(options.body)
      return {
        ok: true,
        async json() {
          return { candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }] }
        },
      }
    },
  })
  assert.equal(gemini.isConfigured(), true)
  const parsed = await gemini.generateJson({
    systemPrompt: 'Sistema',
    userPrompt: 'Consulta de 112340567 y correo test@dom.cr',
  })
  assert.deepEqual(parsed.data, { ok: true })
  assert.equal(parsed.promptHash, createHash('sha256')
    .update('Sistema').update('\n').update('Consulta de [IDENTIFICACION] y correo [CORREO]').digest('hex'))
  assert.equal(capturedBody.contents[0].parts[0].text.includes('112340567'), false)
  assert.match(capturedBody.contents[0].parts[0].text, /\[IDENTIFICACION\]/)
})

test('createProviders consulta Hacienda para datos tributarios y tipo de cambio con bitácora', async () => {
  const queries = []
  let taxRequests = 0
  const fakePool = {
    async query(sql, params) {
      queries.push({ sql, params })
      if (sql.includes('INSERT INTO public.tipos_cambio')) return { rowCount: 1 }
      if (sql.includes('INSERT INTO public.bitacoras_integraciones')) return { rows: [{ fecha_consulta: '2026-06-01T12:00:00Z' }] }
      if (sql.includes('FROM public.tipos_cambio')) {
        return { rows: [{ fecha: params[0], compra: '502.1000', venta: '511.4000', fuente: 'Hacienda' }] }
      }
      return { rows: [] }
    },
  }

  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Costa_Rica', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date())

  const providers = createProviders(fakePool, {
    LEXI_DEMO_PROVIDERS: 'false',
  }, async (url, options) => {
    if (String(url).includes('/fe/ae')) {
      taxRequests += 1
      return { status: 200, async json() {
        return { nombre: 'Empresa Prueba S.A.', situacion: { estado: 'Inscrito', moroso: 'NO', omiso: 'NO' } }
      } }
    }
    assert.equal(String(url), 'https://api.hacienda.go.cr/indicadores/tc/dolar')
  assert.equal(options.method, undefined)
    return { ok: true, async json() { return {
      compra: { fecha: today, valor: 502.10 }, venta: { fecha: today, valor: 511.40 },
    } } }
  })

  const hacienda = await providers.hacienda('3101123456')
  assert.deepEqual(hacienda, { estado: 'encontrado', fuente: 'Hacienda', fecha_consulta: '2026-06-01T12:00:00Z',
    situacion: { estado: 'Inscrito', moroso: 'NO', omiso: 'NO' } })
  assert.deepEqual(await providers.hacienda('3101123456'), hacienda)
  assert.equal(taxRequests, 1, 'una identificación repetida usa la caché temporal')
  const taxLogs = queries.filter(query => query.sql.includes('INSERT INTO public.bitacoras_integraciones'))
  assert.ok(taxLogs.length > 0)
  assert.ok(taxLogs.every(query => !query.params.some(value => String(value).includes('3101123456'))),
    'la bitácora de Hacienda no persiste el número consultado')
  const beforeInvalid = queries.length
  await assert.rejects(providers.hacienda('000000001', undefined, 'fisica'), { status: 400 })
  await assert.rejects(providers.hacienda('1234567890', undefined, 'dimex'), { status: 400 })
  assert.equal(queries.length, beforeInvalid)
  assert.equal((await providers.hacienda('1234567890', undefined, 'nite')).estado, 'encontrado')
  assert.ok(queries.some(q => q.params?.[4]?.includes?.('Inscrito')))

  const exchange = await providers.refreshExchange()
  assert.equal(exchange.desactualizada, false)
  assert.equal(exchange.compra, '502.1000')
  assert.equal(exchange.fuente, 'Hacienda')
  assert.ok(queries.some(q => q.sql.includes('bitacoras_integraciones')))
})

test('createProviders no almacena en caché los fallos de la API tributaria', async () => {
  let taxRequests = 0
  const database = { async query(sql) {
    if (sql.includes('INSERT INTO public.bitacoras_integraciones')) return { rows: [{ fecha_consulta: null }] }
    return { rows: [] }
  } }
  const provider = createProviders(database, {}, async () => {
    taxRequests += 1
    return { status: 503, async json() { return {} } }
  })
  assert.equal((await provider.hacienda('2100042005')).estado, 'error_proveedor')
  assert.equal((await provider.hacienda('2100042005')).estado, 'error_proveedor')
  assert.equal(taxRequests, 2)
})

test('Hacienda conserva la fecha y las tasas de la última lectura cuando falla la consulta', async () => {
  const stored = { fecha: '2025-01-02', compra: '502.1000', venta: '511.4000', fuente: 'Hacienda' }
  const database = {
    async query(sql) {
      assert.doesNotMatch(sql, /INSERT INTO public\.tipos_cambio\s/)
      return { rows: sql.includes('FROM public.tipos_cambio') ? [stored] : [] }
    },
  }
  const provider = createProviders(database, {},
    async () => ({ ok: false, status: 503 }))
  const fallback = await provider.refreshExchange()
  assert.deepEqual(fallback, { ...stored, desactualizada: true, creada: false,
    aviso: 'No se pudo actualizar. Se muestra la última lectura disponible.' })
})

test('createMailer reporta no configurado o envía correo real vía API HTTP simulada', async () => {
  const unconfigured = createMailer({ env: {} })
  assert.equal(unconfigured.isConfigured(), false)
  assert.deepEqual(await unconfigured.send({ to: 'a@b.cr', subject: 'x', text: 'y' }), {
    sent: false, reason: 'unconfigured',
  })

  const configured = createMailer({
    env: { RESEND_API_KEY: 're_test', MAIL_FROM: 'no-responder@lexinorma.cr' },
    request: async () => ({ ok: true, async json() { return { id: 'msg_1' } } }),
  })
  assert.equal(configured.isConfigured(), true)
  assert.deepEqual(await configured.send({ to: 'a@b.cr', subject: 'x', text: 'y' }), {
    sent: true, provider: 'resend', messageId: 'msg_1',
  })
})
