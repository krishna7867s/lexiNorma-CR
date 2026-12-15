import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import { EventEmitter } from 'node:events'
import { readFile } from 'node:fs/promises'
import http from 'node:http'
import { PassThrough } from 'node:stream'
import test from 'node:test'
import { PGlite } from '@electric-sql/pglite'
import bcrypt from 'bcryptjs'
import { createApp } from '../../src/app.js'
import { createAccounts } from '../../src/models/accounts.js'
import { createCases } from '../../src/models/cases.js'
import { createApiRouter } from '../../src/routes/auth.js'
import { createProviders } from '../../src/services/providers.js'

function invokeApp(app, { method = 'GET', path = '/', headers = {}, body, address = '127.0.0.1' } = {}) {
  return new Promise((resolve, reject) => {
    const socket = new PassThrough()
    socket.remoteAddress = address
    const req = new http.IncomingMessage(socket)
    req.method = method
    req.url = path
    const rawHeaders = { host: '127.0.0.1:3000' }
    for (const [k, v] of Object.entries(headers)) rawHeaders[k.toLowerCase()] = v
    const payload = body === undefined ? null : Buffer.isBuffer(body) ? body : Buffer.from(JSON.stringify(body), 'utf8')
    if (payload) {
      rawHeaders['content-type'] ??= 'application/json'
      rawHeaders['content-length'] = String(payload.length)
    }
    req.headers = rawHeaders

    const res = new http.ServerResponse(req)
    const chunks = []
    res.assignSocket(new EventEmitter())
    res.write = (chunk) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
      return true
    }
    res.end = (chunk) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
      const text = Buffer.concat(chunks).toString('utf8')
      const setCookie = res.getHeader('set-cookie')
      resolve({
        status: res.statusCode,
        headers: { ...res.getHeaders(), 'set-cookie': Array.isArray(setCookie) ? setCookie.join('; ') : setCookie },
        text,
        json: () => (text ? JSON.parse(text) : null),
      })
      return res
    }
    app.handle(req, res, reject)
    if (payload) req.push(payload)
    req.push(null)
  })
}

test('Todos los 8 agentes funcionan de punta a punta en PostgreSQL y registran bitácora', async t => {
  const db = new PGlite()
  t.after(() => db.close())
  await db.exec('CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;')

  const loadSql = name => readFile(new URL(`../../db/${name}.sql`, import.meta.url), 'utf8').then(sql => db.exec(sql))
  for (const name of ['001_cuentas', '002_expedientes', '002b_tablas_sistema', '008_gobernanza_usuario']) {
    await loadSql(name)
  }

  const hash = await bcrypt.hash('PruebaSegura2026!', 10)
  await db.query(
    `INSERT INTO public.usuarios (nombre_completo, correo, password_hash) VALUES
      ('María Demo', 'cliente@lexinorma.example', $1),
      ('Diego Demo', 'diego@lexinorma.example', $1),
      ('Colaborador Demo', 'colaborador5@lexinorma.example', $1),
      ('Auditor Demo', 'auditor5@lexinorma.example', $1),
      ('Admin Demo', 'admin5@lexinorma.example', $1)`,
    [hash],
  )
  await db.exec(`
    INSERT INTO public.usuario_roles (id_usuario, id_rol)
    SELECT u.id_usuario, r.id_rol FROM public.usuarios u JOIN public.roles r ON
      (u.correo = 'cliente@lexinorma.example' AND r.nombre = 'Cliente') OR
      (u.correo = 'diego@lexinorma.example' AND r.nombre = 'Cliente') OR
      (u.correo = 'colaborador5@lexinorma.example' AND r.nombre = 'Colaborador') OR
      (u.correo = 'auditor5@lexinorma.example' AND r.nombre = 'Auditor') OR
      (u.correo = 'admin5@lexinorma.example' AND r.nombre = 'Administrador');
    INSERT INTO public.expedientes (codigo_caso, titulo, id_cliente, id_abogado_responsable, estado)
    VALUES
      ('DEMO-001', 'Caso de María', 1, 3, 'Abierto'),
      ('DEMO-002', 'Caso de Diego', 2, NULL, 'Abierto');
  `)

  for (const name of ['003_documentos_demo', '004_operacion_agentes', '005_fuente_validacion', '006_automatizaciones', '007_contrato_demo', '009_indices_y_constraints', '010_contratos_pdf', '011_bloqueo_acceso', '012_rol_activo', '013_gestion_usuarios', '014_colaboradores_expediente', '015_formatos_contrato', '016_ciclo_vigencia_contratos', '017_borradores_contradicciones', '018_revision_comunicados', '019_anulacion_facturas', '020_ciclo_tickets', '021_tareas_contradicciones', '022_recordatorios_contradicciones', '023_facturas_correo', '024_auditoria_general', '025_auditoria_decisiones', '026_catalogo_normativo', '026_creacion_usuarios_admin', '028_hash_prompt_bitacora', '029_historial_respuestas_tickets', '030_aprobaciones_humanas', '031_corregir_estado_codigo_penal_1880', '032_importaciones_catalogo_normativo', '033_solicitudes_registro', '035_tipos_cambio_hacienda', '036_catalogo_normativo_rls']) {
    await loadSql(name)
  }

  for (const table of ['catalogo_leyes', 'catalogo_articulos']) {
    const { rows: [permissions] } = await db.query(`
      SELECT c.relrowsecurity AS rls,
        has_table_privilege('anon', c.oid, 'SELECT') AS anon_select,
        has_table_privilege('authenticated', c.oid, 'SELECT') AS authenticated_select,
        has_table_privilege('service_role', c.oid, 'SELECT') AS service_select,
        has_table_privilege('service_role', c.oid, 'INSERT') AS service_insert
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relname = $1`, [table])
    assert.deepEqual(permissions, { rls: true, anon_select: false, authenticated_select: false,
      service_select: true, service_insert: true })
  }

  await db.query(`INSERT INTO public.tipos_cambio (fecha, compra, venta, fuente) VALUES ('2026-06-01', 500.25, 510.75, 'Hacienda simulado')`)

  const pool = {
    query: (...args) => db.query(...args),
    connect: async () => ({ query: (...args) => db.query(...args), release() {} }),
  }
  const origin = 'http://127.0.0.1:5173'
  const reminderToken = randomBytes(32).toString('hex')
  const originalReminderToken = process.env.N8N_CONTRACT_REMINDER_TOKEN
  process.env.N8N_CONTRACT_REMINDER_TOKEN = reminderToken
  const invoiceEmailToken = randomBytes(32).toString('hex')
  process.env.N8N_INVOICE_EMAIL_TOKEN = invoiceEmailToken
  process.env.N8N_INVOICE_EMAIL_CASE = 'DEMO-001'
  const lawCatalogToken = randomBytes(32).toString('hex')
  const originalLawCatalogToken = process.env.N8N_LAW_CATALOG_TOKEN
  process.env.N8N_LAW_CATALOG_TOKEN = lawCatalogToken
  const providers = createProviders(pool, { LEXI_DEMO_PROVIDERS: 'true' })
  const app = createApp(createApiRouter({
    pool,
    accounts: createAccounts(pool),
    cases: createCases(pool),
    providers,
    aiClient: { isConfigured: () => false },
    secret: randomBytes(32).toString('hex'),
    ttl: 3600,
    secure: false,
    origin,
  }))

  if (originalReminderToken === undefined) delete process.env.N8N_CONTRACT_REMINDER_TOKEN
  else process.env.N8N_CONTRACT_REMINDER_TOKEN = originalReminderToken
  if (originalLawCatalogToken === undefined) delete process.env.N8N_LAW_CATALOG_TOKEN
  else process.env.N8N_LAW_CATALOG_TOKEN = originalLawCatalogToken

  delete process.env.N8N_INVOICE_EMAIL_TOKEN

  const clientAddresses = new Map()
  const call = (path, { method = 'GET', body, cookie, contentType, token, idempotencyKey, address } = {}) => {
    if (cookie && !clientAddresses.has(cookie)) {
      clientAddresses.set(cookie, `127.0.0.${clientAddresses.size + 2}`)
    }
    return invokeApp(app, {
      method,
      path: `/api/${path}`,
      headers: { Origin: origin, ...(cookie ? { Cookie: cookie } : {}), ...(contentType ? { 'content-type': contentType } : {}), ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}) },
      body,
      address: address ?? clientAddresses.get(cookie),
    })
  }

  async function login(email, address) {
    const res = await call('auth/login', { method: 'POST', address, body: { email, password: 'PruebaSegura2026!' } })
    assert.equal(res.status, 204)
    return res.headers['set-cookie'].split(';')[0]
  }

  const [maria, diego, colab, auditor, admin] = await Promise.all([
    login('cliente@lexinorma.example'),
    login('diego@lexinorma.example'),
    login('colaborador5@lexinorma.example'),
    login('auditor5@lexinorma.example'),
    login('admin5@lexinorma.example'),
  ])

  assert.equal((await call('normativa/estado')).status, 401)
  const normativeStatus = await call('normativa/estado', { cookie: maria })
  assert.equal(normativeStatus.status, 200)
  assert.equal(normativeStatus.json().estado, 'vacio')
  assert.equal(normativeStatus.json().catalogo.articulos, 0)

  assert.equal((await call('normativa/consulta', { method: 'POST', body: {
    pregunta: '¿Qué regula la Ley 8968 sobre los datos personales?',
  } })).status, 401)
  const generalLegal = await call('normativa/consulta', { method: 'POST', cookie: maria, body: {
    pregunta: '¿Qué regula la Ley 8968 sobre los datos personales?',
  } })
  assert.equal(generalLegal.status, 200)
  assert.equal(generalLegal.json().estado, 'evidencia_insuficiente')
  assert.ok(generalLegal.json().folio)

  const profilePath = 'cuenta/perfil'
  assert.equal((await call(profilePath, { cookie: maria })).status, 200)
  const profileUpdate = await call(profilePath, {
    method: 'PATCH', cookie: maria, body: { name: 'María Demo', phone: '+506 8888-1122' },
  })
  assert.equal(profileUpdate.status, 200)
  assert.deepEqual(profileUpdate.json(), { id: '1', name: 'María Demo', phone: '+506 8888-1122' })
  assert.equal((await call(profilePath, { method: 'PATCH', body: { name: 'Intruso' } })).status, 401)
  assert.equal((await call(profilePath, { cookie: diego })).json().name, 'Diego Demo')

  const r1 = await call('juridico/DEMO-001/consulta', {
    method: 'POST', cookie: maria,
    body: { fecha: '2026-07-01', pregunta: '¿Cuántos días de preaviso exige el contrato vigente?' },
  })
  assert.equal(r1.status, 200)
  assert.equal(r1.json().dias, 30)
  assert.equal((await call(`juridico/DEMO-001/citas/${r1.json().cita.id}?fecha=2026-07-01`, { cookie: diego })).status, 404)

  assert.equal((await call('auth/login', { method: 'POST', address: '127.0.0.42', body: {
    email: 'missing@example.invalid', password: 'wrong',
  } })).status, 401)
  assert.equal((await call(`juridico/DEMO-001/citas/${r1.json().cita.id}?fecha=2026-07-01`, { cookie: maria })).status, 200)
  const logoutCookie = await login('cliente@lexinorma.example', '127.0.0.42')
  assert.equal((await call('auth/logout', { method: 'POST', cookie: logoutCookie })).status, 204)
  const { rows: auditEvents } = await db.query(
    'SELECT accion, actor, recurso, ip::text AS ip FROM lexinorma_private.auditoria_general ORDER BY id_evento')
  for (const action of ['inicio_sesion', 'acceso_fallido', 'cierre_sesion', 'apertura_cita']) {
    assert.ok(auditEvents.some(event => event.accion === action && event.ip), action)
  }
  assert.equal(auditEvents.find(event => event.accion === 'acceso_fallido').actor, null)
  assert.equal(auditEvents.filter(event => event.accion === 'apertura_cita').length, 1)
  const auditPath = 'agentes/auditoria-general'
  assert.equal((await call(auditPath, { cookie: maria })).status, 403)
  assert.equal((await call(auditPath, { cookie: colab })).status, 403)
  assert.equal((await call(auditPath + '?accion=invalida', { cookie: admin })).status, 400)
  const auditResult = await call(auditPath + '?accion=apertura_cita', { cookie: auditor })
  assert.equal(auditResult.status, 200)
  assert.equal(auditResult.json().length, 1)
  assert.equal(auditResult.json()[0].recurso, 'fragmento:' + r1.json().cita.id)
  assert.deepEqual((await call(auditPath + '?folio=' + auditResult.json()[0].folio, { cookie: admin })).json(), auditResult.json())
  await assert.rejects(db.query('DELETE FROM lexinorma_private.auditoria_general'), /solo admite inserciones/)

  const r2 = await call('juridico/DEMO-001/contradicciones', {
    method: 'POST', cookie: colab,
    body: { fecha: '2026-07-01', adenda: 'La adenda propone un preaviso de 10 días.' },
  })
  assert.equal(r2.status, 200)
  assert.equal(r2.json().semaforo, 'rojo')
  const draftsPath = 'juridico/DEMO-001/contradicciones'
  const draftPath = `${draftsPath}/${r2.json().folio}`
  assert.equal((await call(draftsPath, { cookie: colab })).json()[0].folio, r2.json().folio)
  assert.deepEqual((await call(draftPath, { cookie: admin })).json().cita.id, r2.json().cita.id)
  assert.equal((await call(draftPath, { cookie: maria })).status, 403)
  assert.equal((await call(draftPath.replace('DEMO-001', 'DEMO-002'), { cookie: colab })).status, 404)

  const taskPath = draftPath + '/tarea'
  const tasksPath = 'juridico/DEMO-001/tareas-contradicciones'
  const assign = (cookie, path = taskPath) => call(path, {
    method: 'POST', cookie, body: { vence: '2099-03-01' },
  })
  assert.equal((await assign(maria)).status, 403)
  assert.equal((await assign(colab, taskPath.replace('DEMO-001', 'DEMO-002'))).status, 404)
  assert.equal((await assign(colab)).status, 204)
  assert.equal((await assign(colab)).status, 409)
  const tasks = await call(tasksPath, { cookie: colab })
  assert.equal(tasks.status, 200)
  assert.equal(tasks.json()[0].folio, r2.json().folio)
  assert.equal(tasks.json()[0].cerrada, false)
  assert.equal(tasks.json()[0].vence, '2099-03-01')
  const remind = token => call('automatizaciones/recordatorios-contractuales', { method: 'POST', token })
  assert.equal((await remind('invalid')).status, 401)
  assert.equal((await call('automatizaciones/catalogo-normativo', {
    method: 'POST', token: 'invalid', contentType: 'application/zip', body: Buffer.from('PK'),
  })).status, 401)
  assert.equal((await call('automatizaciones/catalogo-normativo', {
    method: 'POST', token: lawCatalogToken, contentType: 'text/plain', body: 'zip',
  })).status, 415)
  assert.equal((await remind(reminderToken)).json().recordatorios_registrados, 0)
  await db.query("UPDATE lexinorma_private.tareas_contradicciones SET vence_el = CURRENT_DATE - 1")
  assert.equal((await remind(reminderToken)).json().recordatorios_registrados, 1)
  assert.equal((await remind(reminderToken)).json().recordatorios_registrados, 0)
  assert.equal((await call(tasksPath, { cookie: colab })).json()[0].recordatorio, true)
  assert.equal((await call(taskPath + '/cerrar', { method: 'POST', cookie: colab, body: {} })).status, 204)
  assert.equal((await call(tasksPath, { cookie: colab })).json()[0].cerrada, true)

  const r3 = await call('agentes/facturas', {
    method: 'POST', cookie: colab,
    body: {
      expediente: 'DEMO-001', emisor: 'Proveedor ficticio LexiNorma', identificacion: '0000000000',
      numero: 'E2E-001', fecha: '2026-06-01', moneda: 'USD', subtotal: '100.00', impuestos: '13.00', total: '113.00',
    },
  })
  assert.equal(r3.status, 200)
  const lookupTax = (cookie, identificacion, tipo_identificacion) => call('integraciones/hacienda', {
    method: 'POST', cookie, body: { identificacion, tipo_identificacion },
  })
  assert.equal((await lookupTax(maria, '0000000000', 'juridica')).status, 403)
  assert.equal((await lookupTax(colab, '0000000000', 'dimex')).status, 400)
  const tax = await lookupTax(colab, '0000000000', 'juridica')
  assert.equal(tax.status, 200)
  assert.ok(tax.json().fecha_consulta)
  assert.equal((await lookupTax(colab, '0000000002', 'nite')).status, 503)
  assert.equal((await call('agentes/facturas/confirmar', {
    method: 'POST', cookie: colab,
    body: { expediente: 'DEMO-001', id: r3.json().id, confirmar: true, comentario: 'Revisé importes e identificación del emisor.' },
  })).json().estado, 'confirmada')

  const xml = await readFile(new URL('../../../frontend/src/assets/factura-demo.xml', import.meta.url))
  const emailXml = Buffer.from(xml.toString().replace('00100001010000000001','00100001010000000087'))
  const emailHash = createHash('sha256').update(emailXml).digest('hex')
  const importEmail = (token, idempotencyKey = emailHash) => call('automatizaciones/facturas-correo', {
    method: 'POST', token, idempotencyKey, contentType: 'application/xml', body: emailXml,
  })
  assert.equal((await importEmail('invalid')).status, 401)
  providers.simulated = false
  assert.equal((await importEmail(invoiceEmailToken, 'wrong')).status, 400)
  const received = await importEmail(invoiceEmailToken)
  assert.equal(received.status, 201)
  const replayed = await importEmail(invoiceEmailToken)
  providers.simulated = true
  assert.equal(replayed.status, 200)
  assert.deepEqual(replayed.json(), { id: received.json().id, creada: false })
  assert.equal((await db.query('SELECT count(*)::int AS count FROM lexinorma_private.facturas_correo')).rows[0].count, 1)
  await db.query("DELETE FROM lexinorma_private.facturas_correo")
  await db.query("DELETE FROM public.facturas WHERE numero_factura = '00100001010000000087'")

  const extract = (path, cookie, body = xml, contentType = 'application/xml') => call(path, {
    method: 'POST', cookie, body, contentType,
  })
  const extractionPath = 'agentes/facturas/DEMO-001/extraer'
  assert.equal((await extract(extractionPath, maria)).status, 403)
  assert.equal((await extract(extractionPath.replace('DEMO-001', 'DEMO-002'), colab)).status, 404)
  assert.equal((await extract(extractionPath, colab, xml, 'application/pdf')).status, 415)
  assert.equal((await extract(extractionPath, colab, Buffer.from('<!DOCTYPE FacturaElectronica><FacturaElectronica/>'))).status, 415)
  const parsed = await extract(extractionPath, colab)
  assert.equal(parsed.status, 200)
  const { campos, avisos } = parsed.json()
  assert.deepEqual(avisos, [])
  assert.deepEqual(campos, {
    emisor: 'Proveedor ficticio LexiNorma', identificacion: '0000000002', numero: '00100001010000000001',
    fecha: '2026-06-01', moneda: 'CRC', subtotal: '100.00', impuestos: '13.00', total: '113.00',
  })
  const unsaved = await call('agentes/facturas/DEMO-001', { cookie: colab })
  assert.equal(unsaved.json().some(item => item.numero === campos.numero), false)
  const imported = await call('agentes/facturas', { cookie: colab, method: 'POST',
    body: { expediente: 'DEMO-001', ...campos },
  })
  assert.equal(imported.status, 200)
  assert.equal(imported.json().estado, 'pendiente_revision')
  assert.equal(imported.json().validacion, 'error_proveedor')
  for (const [ext, mime] of [['jpg', 'image/jpeg'], ['png', 'image/png']]) {
    const image = await readFile(new URL(`../fixtures/factura-ocr.${ext}`, import.meta.url))
    const ocr = await extract(extractionPath, colab, image, mime)
    assert.equal(ocr.status, 200)
    assert.deepEqual(ocr.json().campos, {
      emisor: 'Proveedor de prueba', identificacion: '0000000002', numero: 'EJEMPLO-101',
      fecha: '2026-06-01', moneda: 'CRC', subtotal: '100.00', impuestos: '13.00', total: '113.00',
    })
    assert.equal((await extract(extractionPath, colab, image, mime === 'image/png' ? 'image/jpeg' : 'image/png')).status, 415)
  }

  const r4 = await call('agentes/conversion', {
    method: 'POST', cookie: auditor,
    body: { fecha: '2026-06-01', operacion: 'venta', monto: '113.00' },
  })
  assert.equal(r4.json().crc, '57714.75')

  const r5 = await call('agentes/consultas', {
    method: 'POST', cookie: maria,
    body: { expediente: 'DEMO-001', asunto: 'Factura urgente', mensaje: 'Necesito copia de factura' },
  })
  assert.equal(r5.status, 200)
  assert.equal(r5.json().estado, 'nuevo')
  const ticketsPath = 'agentes/consultas/DEMO-001'
  assert.equal(r5.json().mensaje, 'Necesito copia de factura')
  assert.equal(r5.json().respuesta_enviada, null)
  const triage = asunto => call('agentes/consultas', { method: 'POST', cookie: maria,
    body: { expediente: 'DEMO-001', asunto, mensaje: '¿Podrían revisar mi contrato?' },
  })
  assert.equal((await triage('Consulta informativa, no es urgente')).status, 200)
  assert.equal((await triage('Consulta sobre el contrato')).status, 200)
  await db.exec(`INSERT INTO public.tickets_consultas
    (id_usuario_cliente, id_expediente, asunto, mensaje, prioridad, estado)
    SELECT u.id_usuario, e.id_expediente, 'Consulta previa de otro titular', 'Mensaje histórico', 'normal', 'en_atencion'
    FROM public.usuarios u CROSS JOIN public.expedientes e
    WHERE u.correo = 'diego@lexinorma.example' AND e.codigo_caso = 'DEMO-001'`)
  const staffQueue = (await call(ticketsPath, { cookie: colab })).json()
  assert.deepEqual(staffQueue.map(ticket => ticket.prioridad), ['alta', 'media', 'media', 'baja'])
  assert.equal(staffQueue[0].categoria, 'facturacion')
  assert.match(staffQueue[0].respuesta_sugerida_ia, /facturación/)
  assert.equal(staffQueue[0].mensaje, 'Necesito copia de factura')
  const ownTickets = (await call(ticketsPath, { cookie: maria })).json()
  assert.equal(ownTickets.length, 3)
  assert.equal(ownTickets.some(ticket => ticket.asunto === 'Consulta previa de otro titular'), false)
  for (const ticket of [r5.json(), ...ownTickets]) {
    assert.equal('respuesta_sugerida_ia' in ticket || 'prioridad' in ticket || 'categoria' in ticket, false)
  }
  assert.equal((await call(ticketsPath, { cookie: diego })).status, 404)
  const advanceTicket = (accion, cookie = colab) => call('agentes/consultas/estado', {
    method: 'POST', cookie, body: { expediente: 'DEMO-001', id: r5.json().id, accion },
  })
  assert.equal((await advanceTicket('iniciar', maria)).status, 403)
  assert.equal((await advanceTicket('cerrar')).status, 409)
  assert.equal((await advanceTicket('iniciar')).json().estado, 'en_atencion')
  assert.equal((await call('agentes/consultas/responder', {
    method: 'POST', cookie: colab,
    body: { expediente: 'DEMO-001', id: r5.json().id, respuesta: 'No publicar', confirmar: false },
  })).status, 400)
  assert.equal((await call('agentes/consultas/responder', {
    method: 'POST', cookie: colab,
    body: { expediente: 'DEMO-001', id: r5.json().id, respuesta: 'Enviada.', confirmar: true },
  })).json().estado, 'respondido')
  const published = (await call(ticketsPath, { cookie: maria })).json().find(ticket => ticket.id === r5.json().id)
  assert.equal(published.estado, 'respondido')
  assert.equal(published.respuesta_enviada, 'Enviada.')
  assert.ok(published.fecha_respuesta)
  assert.deepEqual(published.historial_respuestas.map(item => item.texto), ['Enviada.'])
  assert.ok(published.historial_respuestas[0].fecha)
  assert.equal('respuesta_sugerida_ia' in published, false)
  assert.equal((await advanceTicket('continuar')).json().estado, 'en_atencion')
  assert.equal((await call('agentes/consultas/responder', {
    method: 'POST', cookie: colab,
    body: { expediente: 'DEMO-001', id: r5.json().id, respuesta: 'Agrego el detalle solicitado.', confirmar: true },
  })).json().estado, 'respondido')
  const history = (await call(ticketsPath, { cookie: maria })).json().find(ticket => ticket.id === r5.json().id)
  assert.deepEqual(history.historial_respuestas.map(item => item.texto), ['Enviada.', 'Agrego el detalle solicitado.'])
  await assert.rejects(
    db.query('DELETE FROM public.respuestas_tickets WHERE id_ticket = $1', [r5.json().id]),
    /solo admite inserciones/,
  )
  assert.equal((await advanceTicket('cerrar')).json().estado, 'cerrado')
  const closed = (await call(ticketsPath, { cookie: maria })).json().find(ticket => ticket.id === r5.json().id)
  assert.equal(closed.estado, 'cerrado')
  assert.deepEqual(closed.historial_respuestas, history.historial_respuestas)

  const r6 = await call('agentes/reportes', {
    method: 'POST', cookie: auditor,
    body: { desde: '2026-01-01', hasta: '2026-12-31' },
  })
  assert.equal(r6.json().facturas_confirmadas, 1)
  const period = { desde: '2026-06-01', hasta: '2026-06-01' }
  const selectedReport = await call('agentes/reportes', { method: 'POST', cookie: auditor,
    body: { ...period, indicadores: ['total_confirmado_crc'] },
  })
  assert.equal(selectedReport.status, 200)
  assert.equal(selectedReport.json().facturas_confirmadas, undefined)
  const [totalIndicator] = selectedReport.json().indicadores
  assert.equal(totalIndicator.valor, '57714.75')
  const indicatorPath = 'agentes/reportes/indicadores/total_confirmado_crc?' + new URLSearchParams(period)
  assert.deepEqual((await call(indicatorPath, { cookie: auditor })).json().indicador, totalIndicator)
  assert.equal((await call(indicatorPath, { cookie: colab })).status, 403)
  assert.equal((await call(indicatorPath, { cookie: maria })).status, 403)
  assert.equal((await call(indicatorPath.replace('total_confirmado_crc', 'desconocido'), { cookie: auditor })).status, 404)
  assert.equal((await call('agentes/reportes', { method: 'POST', cookie: auditor,
    body: { ...period, indicadores: ['tickets_recibidos', 'tickets_recibidos'] },
  })).status, 400)

  await db.exec(`INSERT INTO public.facturas
    (numero_factura, id_entidad, id_expediente, fecha_emision, moneda, subtotal, impuestos, total, estado_revision)
    SELECT 'RF11-' || e.codigo_caso, f.id_entidad, e.id_expediente, '2026-06-01', 'CRC', 200, 26, 226, 'confirmada'
    FROM public.facturas f CROSS JOIN public.expedientes e
    WHERE f.numero_factura = 'E2E-001' AND e.codigo_caso IN ('DEMO-001', 'DEMO-002');
    UPDATE public.tipos_cambio SET venta = 520 WHERE fecha = '2026-06-01'`)
  const summaryPath = 'agentes/conversion/resumen?desde=2026-06-01&hasta=2026-06-01'
  const byCase = await call(summaryPath, { cookie: colab })
  assert.equal(byCase.status, 200)
  const scopedSummary = byCase.json()
  assert.deepEqual(scopedSummary.grupos, [
    { expediente: 'DEMO-001', moneda: 'CRC', cantidad: 1, total: '226.00', total_crc: '226.00', sin_equivalente: 0 },
    { expediente: 'DEMO-001', moneda: 'USD', cantidad: 1, total: '113.00', total_crc: '57714.75', sin_equivalente: 0 },
  ])
  assert.equal(scopedSummary.facturas.length, 2)
  assert.equal(scopedSummary.facturas[0].tasa, '510.7500')
  assert.equal(scopedSummary.facturas[0].fecha_tasa, '2026-06-01')
  assert.equal(scopedSummary.facturas[0].fuente_tipo_cambio, 'Hacienda simulado')
  assert.equal('emisor' in scopedSummary.facturas[0], false)
  const allCurrencies = (await call(summaryPath, { cookie: auditor })).json()
  assert.deepEqual(allCurrencies.grupos.map(group => group.expediente), ['DEMO-001', 'DEMO-001', 'DEMO-002'])
  assert.equal((await call(summaryPath, { cookie: maria })).status, 403)
  assert.equal((await call(summaryPath + '&expediente=demo-002', { cookie: admin })).json().grupos.length, 1)
  assert.deepEqual((await call(summaryPath + '&expediente=DEMO-002', { cookie: colab })).json().grupos, [])
  const afterFirst = (await call(summaryPath + '&despues=' + scopedSummary.facturas[0].id, { cookie: colab })).json()
  assert.equal(afterFirst.facturas.length, 1)
  assert.deepEqual(afterFirst.grupos, scopedSummary.grupos)
  assert.equal((await call('agentes/conversion/resumen?desde=2026-06-02&hasta=2026-06-01', { cookie: auditor })).status, 400)

  const voidInvoice = (cookie, overrides = {}) => call('agentes/facturas/anular', {
    method: 'POST', cookie, body: { expediente: 'DEMO-001', id: r3.json().id,
      confirmar: true, motivo: 'Comprobante sustituido', ...overrides },
  })
  assert.equal((await voidInvoice(maria)).status, 403)
  assert.equal((await voidInvoice(colab, { expediente: 'DEMO-002' })).status, 404)
  assert.equal((await voidInvoice(colab, { confirmar: false })).status, 400)
  assert.equal((await voidInvoice(colab)).json().estado, 'anulada')
  assert.equal((await voidInvoice(colab)).status, 409)
  const clientInvoice = (await call('agentes/facturas/DEMO-001', { cookie: maria })).json()
    .find(item => item.id === r3.json().id)
  assert.equal(clientInvoice.estado, 'anulada')
  assert.equal(clientInvoice.motivo_anulacion, null)
  const afterVoid = (await call(summaryPath, { cookie: colab })).json()
  assert.deepEqual(afterVoid.grupos, scopedSummary.grupos.filter(group => group.moneda === 'CRC'))

  const r7 = await call('agentes/privacidad', {
    method: 'POST', cookie: admin,
    body: { formulario: 'Nombre Persona Ficticia, cédula 1-2345-6789, salario y diagnóstico médico.' },
  })
  assert.equal(r7.json().hallazgos.length, 3)
  const healthRisk = r7.json().hallazgos.find(item => item.id === 'salud')
  assert.deepEqual(healthRisk.fuentes, ['ley-9', 'ley-10', 'politica-4'])
  assert.doesNotMatch(JSON.stringify(r7.json()), /Persona Ficticia|1-2345-6789/)
  assert.equal((await call('agentes/privacidad', {
    method: 'POST', cookie: maria, body: { formulario: 'Cédula' },
  })).status, 403)

  const r8 = await call('agentes/comunicados', {
    method: 'POST', cookie: colab,
    body: { tema: 'Aviso institucional', audiencia: 'clientes, Persona Ficticia', contexto: 'Mantenimiento. Canal alternativo para DEMO-001.' },
  })
  assert.equal(r8.status, 200)
  assert.match(r8.json().texto, /servicios digitales/)
  assert.match(r8.json().texto, /canal alternativo/)
  assert.doesNotMatch(r8.json().texto, /Persona Ficticia|DEMO-001/)
  const approve = { id: r8.json().id, texto: 'Comunicado aprobado.', accion: 'aprobar', comentario: 'Revisé el texto y la audiencia.' }
  assert.equal((await call('agentes/comunicados/guardar', {
    method: 'POST', cookie: colab, body: { ...approve, confirmar: false },
  })).status, 400)
  const savedAnnouncement = await call('agentes/comunicados/guardar', {
    method: 'POST', cookie: colab,
    body: { id: approve.id, texto: 'Borrador ajustado.', texto_original: r8.json().texto, accion: 'guardar' },
  })
  assert.equal(savedAnnouncement.json().estado, 'borrador')
  assert.equal((await call('agentes/comunicados/guardar', {
    method: 'POST', cookie: colab,
    body: { ...approve, texto_original: r8.json().texto, confirmar: true },
  })).status, 409)
  const approved = await call('agentes/comunicados/guardar', {
    method: 'POST', cookie: colab, body: { ...approve, confirmar: true },
  })
  assert.equal(approved.json().estado, 'aprobado')
  assert.ok(approved.json().fecha_revision && approved.json().revisado_por)
  assert.equal(approved.json().comentario_revision, approve.comentario)
  assert.equal((await call('agentes/comunicados/guardar', {
    method: 'POST', cookie: colab,
    body: { id: approve.id, texto: 'Cambio posterior.' },
  })).status, 409)
  const second = await call('agentes/comunicados', {
    method: 'POST', cookie: colab, body: { tema: 'Reunión', audiencia: 'personal' },
  })
  const discarded = await call('agentes/comunicados/guardar', {
    method: 'POST', cookie: colab,
    body: { id: second.json().id, accion: 'descartar', confirmar: true, comentario: 'La convocatoria ya no se necesita.' },
  })
  assert.equal(discarded.json().estado, 'descartado')
  assert.equal(discarded.json().texto, second.json().texto)
  assert.ok(discarded.json().fecha_revision)

  assert.equal((await call('agentes/aprobaciones', { cookie: maria })).status, 403)
  assert.equal((await call('agentes/aprobaciones', { cookie: colab })).status, 403)
  const approvals = await call('agentes/aprobaciones', { cookie: auditor })
  assert.equal(approvals.status, 200)
  assert.deepEqual(approvals.json().map(item => item.decision).sort(), [
    'aprobar_comunicado', 'confirmar_factura', 'descartar_comunicado',
  ].sort())
  assert.equal(approvals.json().find(item => item.decision === 'confirmar_factura').comentario,
    'Revisé importes e identificación del emisor.')
  assert.equal((await call('agentes/aprobaciones', { cookie: admin })).status, 200)
  await assert.rejects(db.query('DELETE FROM public.aprobaciones'), /solo admite inserciones/)

  const audit = await call('agentes/bitacora', { cookie: auditor })
  assert.equal(audit.status, 200)
  assert.doesNotMatch(JSON.stringify(audit.json()), /Persona Ficticia|1-2345-6789/)
  const entry = audit.json().find(row => row.agente === 'consultas')
  const auditFilter = `agentes/bitacora?agente=consultas&folio=${entry.folio}`
  assert.deepEqual((await call(auditFilter, { cookie: auditor })).json(), [entry])
  assert.deepEqual((await call(auditFilter.replace('consultas', 'facturas'), { cookie: auditor })).json(), [])
  assert.equal((await call(auditFilter, { cookie: maria })).status, 403)
  assert.equal((await call('agentes/bitacora?folio=0', { cookie: auditor })).status, 400)
  assert.equal((await call('agentes/bitacora?agente=inexistente', { cookie: auditor })).status, 400)
  const logged = new Set(audit.json().map(row => row.agente))
  for (const expected of ['asistente_juridico', 'contradicciones', 'facturas', 'conversion', 'consultas', 'reportes', 'privacidad', 'comunicados']) {
    assert.ok(logged.has(expected), `Falta ${expected} en bitácora`)
  }

  await db.exec(`INSERT INTO public.usuario_roles (id_usuario, id_rol)
    SELECT u.id_usuario, r.id_rol FROM public.usuarios u CROSS JOIN public.roles r
    WHERE u.correo = 'admin5@lexinorma.example' AND r.nombre = 'Cliente'`)
  const multirole = 'admin5@lexinorma.example'
  const multilogin = extra => call('auth/login', {
    method: 'POST', body: { email: multirole, password: 'PruebaSegura2026!', ...extra },
  })
  const selection = await multilogin()
  assert.equal(selection.status, 200)
  assert.deepEqual(selection.json().roles, ['Administrador', 'Cliente'])
  assert.equal(selection.headers['set-cookie'], undefined)
  assert.equal((await multilogin({ rol: 'Auditor' })).status, 403)

  const selected = await multilogin({ rol: 'Cliente' })
  assert.equal(selected.status, 204)
  const clientOnly = selected.headers['set-cookie'].split(';')[0]
  const roleClaim = cookie => JSON.parse(Buffer.from(cookie.split('.')[1], 'base64url'))
  assert.equal(roleClaim(clientOnly).rol, 'Cliente')
  const self = await call('auth/session', { cookie: clientOnly })
  assert.deepEqual(self.json().roles, ['Cliente'])
  assert.deepEqual(self.json().availableRoles, ['Administrador', 'Cliente'])
  assert.deepEqual((await call('agentes', { cookie: clientOnly })).json().map(agent => agent.id), ['consultas'])
  const clientAgentCases = await call('agentes/expedientes', { cookie: maria })
  assert.equal(clientAgentCases.status, 200)
  assert.deepEqual(clientAgentCases.json().map(item => item.code), ['DEMO-001'])
  assert.equal((await call('gestion/acceso/bloqueos', { cookie: clientOnly })).status, 403)
  assert.equal((await call('auth/session/rol', { method: 'POST', cookie: clientOnly, body: { rol: 'Auditor' } })).status, 403)

  const switchResponse = await call('auth/session/rol', {
    method: 'POST', cookie: clientOnly, body: { rol: 'Administrador' },
  })
  assert.equal(switchResponse.status, 204)
  const adminOnly = switchResponse.headers['set-cookie'].split(';')[0]
  assert.equal(roleClaim(adminOnly).rol, 'Administrador')
  assert.equal(roleClaim(adminOnly).exp, roleClaim(clientOnly).exp)
  assert.equal((await call('auth/session', { cookie: clientOnly })).status, 401)
  assert.equal((await call('gestion/acceso/bloqueos', { cookie: adminOnly })).status, 200)
  assert.equal((await call('expedientes', { cookie: adminOnly })).status, 403)
  const roleAudit = await db.query("SELECT rol_anterior, rol_nuevo FROM lexinorma_private.bitacora_seguridad WHERE accion = 'cambio_rol_activo'")
  assert.deepEqual(roleAudit.rows, [{ rol_anterior: 'Cliente', rol_nuevo: 'Administrador' }])

  const usersPath = 'gestion/usuarios'
  assert.equal((await call(usersPath)).status, 401)
  assert.equal((await call(usersPath, { cookie: clientOnly })).status, 401)
  assert.equal((await call(usersPath, { cookie: maria })).status, 403)
  const registration = await call('auth/register', { method: 'POST', body: {
    nombre_completo: 'Solicitante Demo', correo: 'solicitante@lexinorma.example', password: 'ClaveSolicitudSegura2026!',
    acepta_privacidad: true, acepta_terminos: true,
  }, address: '127.0.0.50' })
  assert.equal(registration.status, 201)
  assert.equal(registration.json().status, 'pendiente')
  assert.match(registration.json().message, /aprobar/i)
  const blockedLogin = await call('auth/login', { method: 'POST', body: {
    email: 'solicitante@lexinorma.example', password: 'ClaveSolicitudSegura2026!',
  }, address: '127.0.0.50' })
  assert.equal(blockedLogin.status, 401)
  const pendingPage = await call(`${usersPath}?buscar=solicitante%40lexinorma.example&estado=pendiente`, { cookie: adminOnly })
  assert.equal(pendingPage.status, 200)
  const pendingUser = pendingPage.json().usuarios[0]
  assert.equal(pendingUser.estado, 'pendiente')
  assert.deepEqual(pendingUser.roles, [])
  const approval = await call(`${usersPath}/${pendingUser.id}/aprobar`, { method: 'POST', cookie: adminOnly })
  assert.equal(approval.status, 200)
  assert.equal(approval.json().estado, 'activo')
  assert.deepEqual(approval.json().roles, ['Cliente'])
  const approvedLogin = await call('auth/login', { method: 'POST', body: {
    email: 'solicitante@lexinorma.example', password: 'ClaveSolicitudSegura2026!',
  }, address: '127.0.0.50' })
  assert.equal(approvedLogin.status, 204)
  const approvedSession = await call('auth/session', { cookie: approvedLogin.headers['set-cookie'].split(';')[0] })
  assert.equal(approvedSession.status, 200)
  assert.deepEqual(approvedSession.json().roles, ['Cliente'])
  const rejectedRequest = await call('auth/register', { method: 'POST', body: {
    nombre_completo: 'Solicitud Rechazada', correo: 'rechazada@lexinorma.example', password: 'ClaveSolicitudSegura2026!',
    acepta_privacidad: true, acepta_terminos: true,
  }, address: '127.0.0.52' })
  assert.equal(rejectedRequest.status, 201)
  const rejectedUser = (await call(`${usersPath}?buscar=rechazada%40lexinorma.example&estado=pendiente`, { cookie: adminOnly })).json().usuarios[0]
  const rejection = await call(`${usersPath}/${rejectedUser.id}/rechazar`, { method: 'POST', cookie: adminOnly })
  assert.equal(rejection.status, 200)
  assert.equal(rejection.json().estado, 'rechazado')
  assert.deepEqual(rejection.json().roles, [])
  assert.equal((await call('auth/login', { method: 'POST', body: {
    email: 'rechazada@lexinorma.example', password: 'ClaveSolicitudSegura2026!',
  }, address: '127.0.0.52' })).status, 401)
  const createdUser = await call(usersPath, { method: 'POST', cookie: adminOnly, body: {
    nombre_completo: 'Persona Nueva', correo: 'nueva@lexinorma.example', password: 'ClaveInicialSegura2026!', rol: 'Colaborador',
  } })
  assert.equal(createdUser.status, 201)
  assert.deepEqual(createdUser.json().roles, ['Colaborador'])
  assert.equal(createdUser.json().password_hash, undefined)
  assert.equal((await call(usersPath, { method: 'POST', cookie: adminOnly, body: {
    nombre_completo: 'Duplicada', correo: 'nueva@lexinorma.example', password: 'ClaveInicialSegura2026!', rol: 'Cliente',
  } })).status, 409)
  const newLogin = await call('auth/login', { method: 'POST', body: {
    email: 'nueva@lexinorma.example', password: 'ClaveInicialSegura2026!',
  }, address: '127.0.0.51' })
  assert.equal(newLogin.status, 204)
  const newSession = await call('auth/session', { cookie: newLogin.headers['set-cookie'].split(';')[0] })
  assert.equal(newSession.status, 200)
  assert.deepEqual(newSession.json().roles, ['Colaborador'])
  const found = await call(`${usersPath}?buscar=DIEGO%20DEMO&estado=activo`, { cookie: adminOnly })
  assert.equal(found.status, 200)
  const { usuarios, cuentaActual } = found.json()
  assert.equal(usuarios.length, 1)
  const [target] = usuarios
  assert.equal(target.correo, 'diego@lexinorma.example')
  assert.deepEqual(target.roles, ['Cliente'])
  const change = (userId, action, role) => call(`${usersPath}/${userId}/${action}`, {
    method: 'POST', cookie: adminOnly, body: { rol: role },
  })
  assert.equal((await change(cuentaActual, 'retirar', 'Administrador')).status, 409)
  assert.equal((await change(cuentaActual, 'desactivar')).status, 409)
  const assigned = await change(target.id, 'asignar', 'Auditor')
  assert.equal(assigned.status, 200)
  assert.deepEqual(assigned.json().roles, ['Auditor', 'Cliente'])
  assert.equal((await change(target.id, 'asignar', 'Auditor')).status, 200)
  assert.deepEqual((await call('auth/session', { cookie: diego })).json().availableRoles, ['Auditor', 'Cliente'])
  assert.equal((await change(target.id, 'retirar', 'Auditor')).status, 200)
  assert.equal((await call('auth/session', { cookie: diego })).status, 401)
  const nextDiego = await login(target.correo)
  assert.equal((await change(target.id, 'desactivar')).status, 200)
  assert.equal((await call('auth/session', { cookie: nextDiego })).status, 401)
  const inactive = await call(`${usersPath}?buscar=${target.correo}&estado=inactivo`, { cookie: adminOnly })
  assert.equal(inactive.json().usuarios[0].estado, 'inactivo')
  const userAudit = await db.query(
    `SELECT id_actor::text, accion, antes, despues FROM lexinorma_private.bitacora_seguridad
     WHERE id_usuario = $1 AND antes IS NOT NULL ORDER BY id_evento`, [target.id],
  )
  const { rows: decisionEvents } = await db.query(
    "SELECT accion, recurso FROM lexinorma_private.auditoria_general WHERE recurso <> 'sesion' ORDER BY id_evento")
  for (const action of ['cambio_rol_activo', 'asignacion_rol', 'retiro_rol', 'desactivacion_usuario', 'creacion_usuario', 'solicitud_registro', 'aprobacion_solicitud', 'rechazo_solicitud', 'aprobacion_factura', 'aprobacion_comunicado']) {
    assert.ok(decisionEvents.some(row => row.accion === action), action)
  }
  assert.deepEqual(decisionEvents.filter(row => row.recurso === 'cuenta:' + target.id).map(row => row.accion),
    ['asignacion_rol', 'retiro_rol', 'desactivacion_usuario'])
  const { rows: [clientAccount] } = await db.query("SELECT id_usuario FROM public.usuarios WHERE correo = 'cliente@lexinorma.example'")
  const removal = await createAccounts(pool).deactivateAccount({
    userId: clientAccount.id_usuario, reason: 'Prueba', retentionDetail: 'Prueba', ip: '127.0.0.42',
  })
  assert.equal((await db.query(
    "SELECT recurso FROM lexinorma_private.auditoria_general WHERE accion = 'baja_cuenta' AND actor = $1",
    [clientAccount.id_usuario],
  )).rows[0].recurso, 'solicitud:' + removal.id)
  const original = { estado: 'activo', roles: ['Cliente'] }
  const withAuditor = { estado: 'activo', roles: ['Auditor', 'Cliente'] }
  assert.deepEqual(userAudit.rows, [
    { id_actor: cuentaActual, accion: 'asignacion_rol', antes: original, despues: withAuditor },
    { id_actor: cuentaActual, accion: 'retiro_rol', antes: withAuditor, despues: original },
    { id_actor: cuentaActual, accion: 'desactivacion_usuario', antes: original, despues: { ...original, estado: 'inactivo' } },
  ])
  await db.query(
    `UPDATE public.documentos SET estado_vigencia = 'retirada', estado_indexacion = 'retirado'
     WHERE id_documento = (SELECT id_documento FROM public.fragmentos_rag WHERE id_fragmento = $1)`,
    [r2.json().cita.id],
  )
  const unavailableSource = (await call(draftPath, { cookie: colab })).json()
  assert.equal(unavailableSource.semaforo, 'amarillo')
  assert.equal(unavailableSource.cita, undefined)
  assert.equal(unavailableSource.sugerencia, undefined)
  await db.exec(`DELETE FROM public.usuario_roles ur USING public.usuarios u, public.roles r
    WHERE ur.id_usuario = u.id_usuario AND ur.id_rol = r.id_rol
      AND u.correo = 'admin5@lexinorma.example' AND r.nombre = 'Administrador'`)
  assert.equal((await call('auth/session', { cookie: adminOnly })).status, 401)

})
