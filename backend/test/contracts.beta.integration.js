import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { readdir, readFile } from 'node:fs/promises'
import test from 'node:test'
import { PGlite } from '@electric-sql/pglite'
import bcrypt from 'bcryptjs'
import { createApp } from '../src/app.js'
import { createAccounts } from '../src/models/accounts.js'
import { createCases } from '../src/models/cases.js'
import { createApiRouter } from '../src/routes/auth.js'
import { todayCR } from '../src/services/agentAccess.js'

function selectablePdf(pages) {
  const pageIds = pages.map((_, index) => 4 + index * 2)
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count ${pages.length} /Kids [${pageIds.map(id => id + ' 0 R').join(' ')}] >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
  ]
  for (const [index, text] of pages.entries()) {
    const fontSize = text.length > 95 ? 8 : 12
    const stream = `BT /F1 ${fontSize} Tf 72 720 Td (${text}) Tj ET`
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${pageIds[index] + 1} 0 R >>`,
      `<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`,
    )
  }
  let source = '%PDF-1.4\n'
  const offsets = ['0000000000 65535 f ']
  for (const [index, object] of objects.entries()) {
    offsets.push(String(Buffer.byteLength(source, 'latin1')).padStart(10, '0') + ' 00000 n ')
    source += `${index + 1} 0 obj\n${object}\nendobj\n`
  }
  const xref = Buffer.byteLength(source, 'latin1')
  source += `xref\n0 ${offsets.length}\n${offsets.join('\n')}\ntrailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return Buffer.from(source, 'latin1')
}

test('Beta: carga privada atómica, historial por fecha y Rayos X con PostgreSQL aislado', async t => {
  const db = new PGlite()
  t.after(() => db.close())
  await db.exec('CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;')
  const migrations = new URL('../db/', import.meta.url)
  const migration = async name => {
    const sql = await readFile(new URL(name, migrations), 'utf8')
    try {
      await db.exec(sql)
    } catch (cause) {
      throw new Error(`Falló el script ${name}`, { cause })
    }
  }
  for (const name of (await readdir(migrations)).filter(name => name.endsWith('.sql')).sort()) {
    await migration(name)
  }
  await migration('029_historial_respuestas_tickets.sql')
  await migration('030_aprobaciones_humanas.sql')
  await db.query(`INSERT INTO public.catalogo_leyes
      (scij_id, identificador, titulo, tipo, fecha_norma, estado, version, fuente_url, fecha_extraccion, ruta_origen)
    VALUES (8968, 'Ley 8968', 'Ley de prueba para consulta normativa', 'ley', '2011-08-05', 'vigente',
      'fixture vigente', 'https://example.test/ley-8968', '2026-12-01', 'fixture/8968.md')`)
  await db.query(`INSERT INTO public.catalogo_articulos (scij_id, orden, etiqueta, texto)
    VALUES (8968, 5, 'Artículo 5', 'El consentimiento informado protege los datos personales antes de iniciar el tratamiento.')`)
  await db.query(`INSERT INTO public.catalogo_leyes
      (scij_id, identificador, titulo, tipo, fecha_norma, estado, version, fuente_url, fecha_extraccion, ruta_origen)
    VALUES (8969, 'Ley 8968', 'Edición anterior de prueba', 'ley', '2011-08-05', 'derogada', 'fixture anterior',
      'https://example.test/ley-8968-anterior', '2026-10-01', 'fixture/8968-anterior.md')`)
  await db.query(`INSERT INTO public.catalogo_articulos (scij_id, orden, etiqueta, texto)
    VALUES (8969, 5, 'Artículo 5', 'La cooperativa puede convocar la asamblea mediante un aviso digital bajo esta edición derogada.')`)
  await db.query(`INSERT INTO public.catalogo_leyes
      (scij_id, identificador, titulo, tipo, fecha_norma, estado, version, fuente_url, fecha_extraccion, ruta_origen)
    VALUES (2, '2', 'Código de Trabajo', 'código', '1943-08-27', 'vigente', 'fixture vigente',
      'https://example.test/codigo-trabajo', '2026-12-01', 'fixture/codigo-trabajo.md')`)
  await db.query(`INSERT INTO public.catalogo_articulos (scij_id, orden, etiqueta, texto)
    VALUES (2, 28, 'Artículo 28', 'Texto de prueba del artículo veintiocho, guardado en el catálogo normativo aislado.')`)
  await db.query(`INSERT INTO public.catalogo_leyes
      (scij_id, identificador, titulo, tipo, fecha_norma, estado, version, fuente_url, fecha_extraccion, ruta_origen)
    VALUES (4179, 'Ley 4179', 'Ley de Asociaciones Cooperativas de prueba', 'ley', '1982-08-22', 'vigente',
      'fixture vigente', 'https://example.test/ley-4179', '2026-12-01', 'fixture/4179.md')`)
  await db.query(`INSERT INTO public.catalogo_articulos (scij_id, orden, etiqueta, texto)
    VALUES (4179, 50, 'Artículo 50', 'La cooperativa puede convocar la asamblea mediante un aviso digital y conservar la constancia de sus acuerdos.')`)
  const password = 'ContratoBeta2026!'
  const hash = await bcrypt.hash(password, 10)
  await db.query(`INSERT INTO public.usuarios (nombre_completo, correo, password_hash)
    VALUES ('María Demo','maria@example.test',$1), ('Diego Demo','diego@example.test',$1),
           ('Colaboradora Demo','staff@example.test',$1), ('Administradora Demo','admin@example.test',$1),
           ('Colaborador adicional','extra@example.test',$1)`, [hash])
  await db.exec(`INSERT INTO public.usuario_roles (id_usuario, id_rol)
    SELECT account.id, r.id_rol
    FROM (VALUES (1, 'Cliente'), (2, 'Cliente'), (3, 'Colaborador'), (4, 'Administrador'), (5, 'Colaborador')) AS account(id, role)
    JOIN public.roles r ON r.nombre = account.role;
    INSERT INTO public.expedientes (codigo_caso,titulo,id_cliente,id_abogado_responsable,estado)
    VALUES ('DEMO-002','Caso de Diego',2,NULL,'Abierto');`)

  const pool = {
    query: (...args) => db.query(...args),
    connect: async () => ({ query: (...args) => db.query(...args), release() {} }),
  }
  const origin = 'http://127.0.0.1:5173'
  const previousLoginLimit = process.env.LOGIN_RATE_LIMIT_MAX
  process.env.LOGIN_RATE_LIMIT_MAX = '20'
  t.after(() => {
    if (previousLoginLimit === undefined) delete process.env.LOGIN_RATE_LIMIT_MAX
    else process.env.LOGIN_RATE_LIMIT_MAX = previousLoginLimit
  })
  const ragInputs = []
  const normativeRagInputs = []
  const aiClient = {
    isConfigured: () => true,
    async generateJson({ userPrompt }) {
      const data = JSON.parse(userPrompt)
      if (data.pregunta?.includes('aviso digital')) {
        normativeRagInputs.push(data.fragmentos)
        const source = data.fragmentos.find(fragment => fragment.id.startsWith('norma:'))
        if (!source) return null
        return { provider: 'prueba', model: 'catalogo', data: {
          afirmaciones: [{ texto: 'La norma de prueba contempla convocatoria por aviso digital.',
            citaId: source.id, extracto: 'convocar la asamblea mediante un aviso digital' }],
          sin_respaldo: [],
        } }
      }
      if (data.pregunta?.includes('consentimiento informado sobre datos personales')) {
        const source = data.fragmentos.find(fragment => fragment.id.startsWith('norma:'))
        if (!source) return null
        return { provider: 'prueba', model: 'catalogo', data: {
          afirmaciones: [{ texto: 'El artículo vincula el consentimiento informado con los datos personales.',
            citaId: source.id, extracto: 'El consentimiento informado protege los datos personales' }],
          sin_respaldo: [],
        } }
      }
      if (!data.pregunta?.includes('indemnización especial')) return null
      ragInputs.push(data.fragmentos)
      const source = data.fragmentos.find(fragment => fragment.etiqueta.includes('Cláusula 5'))
      if (!source) return null
      return { provider: 'prueba', model: 'citas', data: {
        afirmaciones: [{ texto: 'Las comunicaciones se envían por escrito.', citaId: source.id,
          extracto: 'Las comunicaciones se envían por escrito.' }],
        sin_respaldo: ['Indemnización especial.'],
      } }
    },
  }
  const app = createApp(createApiRouter({
    pool, accounts: createAccounts(pool), cases: createCases(pool), origin,
    secret: randomBytes(32).toString('hex'), ttl: 600, secure: false, aiClient,
  }))
  app.set('trust proxy', 'loopback')
  const server = app.listen(0, '127.0.0.1')
  t.after(() => server.close())
  await once(server, 'listening')

  let clientAddress = '192.0.2.1'
  function request(path, { cookie, body, method = 'GET', type = 'application/json', source = origin, address = clientAddress } = {}) {
    return fetch(`http://127.0.0.1:${server.address().port}/api${path}`, {
      method,
      headers: { origin: source, 'x-forwarded-for': address, ...(cookie ? { cookie } : {}), ...(body ? { 'content-type': type } : {}) },
      body: Buffer.isBuffer(body) ? body : JSON.stringify(body),
    })
  }

  async function login(name) {
    const response = await request('/auth/login', {
      method: 'POST', body: { email: `${name}@example.test`, password },
    })
    assert.equal(response.status, 204)
    return response.headers.getSetCookie()[0].split(';')[0]
  }

  const maria = await login('maria')
  const diego = await login('diego')
  const staff = await login('staff')
  const admin = await login('admin')
  const management = '/gestion/expedientes'
  assert.equal((await request(`${management}/asignables`, { cookie: maria })).status, 403)
  const people = await request(`${management}/asignables`, { cookie: admin })
  assert.equal(people.status, 200)
  assert.deepEqual((await people.json()).map(({ id }) => id).sort(), ['1', '2', '3', '5'])
  const newCase = { codigo: 'demo-001', titulo: 'Expediente ficticio nuevo', cliente: '1', colaborador: '3' }
  const create = (cookie, body = newCase, options = {}) => request(management, { cookie, body, method: 'POST', ...options })
  assert.equal((await create(maria)).status, 403)
  assert.equal((await create(staff)).status, 403)
  assert.equal((await create(admin, newCase, { source: 'https://example.test' })).status, 403)
  assert.equal((await create(admin, { ...newCase, colaborador: '2' })).status, 400)
  const created = await create(admin)
  assert.equal(created.status, 201)
  assert.equal((await created.json()).code, 'DEMO-001')
  assert.equal((await create(admin)).status, 409)
  const clientCases = await request('/expedientes', { cookie: maria })
  assert.ok((await clientCases.json()).some(item => item.code === 'DEMO-001'))
  assert.equal((await request('/expedientes/DEMO-001', { cookie: maria })).status, 200)
  assert.equal((await request('/expedientes/DEMO-001', { cookie: diego })).status, 404)
  await migration('003_documentos_demo.sql')
  await migration('007_contrato_demo.sql')
  const route = '/juridico/DEMO-001/contratos'
  const series = await request(route, { cookie: staff })
  assert.equal(series.status, 200)
  const [base] = await series.json()
  const pdf = selectablePdf([
    'Portada del contrato',
    'Cláusula 4. Para terminar el contrato, se exige un preaviso de 45 días.',
    'Cláusula 5. Las comunicaciones se envían por escrito.',
    'Cláusula 6. El pago se realizará dentro de 30 días naturales desde la recepción de la factura.',
    'Cláusula 7. La entrega se realizará dentro de 10 días naturales desde la recepción de la orden de compra.',
  ])
  const upload = (path, cookie = staff, body = pdf, options = {}) =>
    request(path, { cookie, method: 'POST', type: 'application/pdf', body, ...options })

  const future = 2027
  const starts = `${future}-01-01`
  const uploadPath = `${route}?base=${base.id}&desde=${starts}`
  assert.equal((await upload(uploadPath, undefined, pdf, { cookie: null })).status, 401)
  assert.equal((await upload(uploadPath, maria)).status, 403)
  assert.equal((await upload(uploadPath.replace('DEMO-001', 'DEMO-002'))).status, 404)
  assert.equal((await upload(uploadPath, staff, pdf, { source: 'https://example.test' })).status, 403)
  assert.equal((await upload(uploadPath, staff, pdf, { type: 'text/plain' })).status, 415)
  assert.equal((await upload(uploadPath, staff, Buffer.from('no PDF'))).status, 415)
  assert.equal((await upload(uploadPath, staff, Buffer.alloc(10 * 1024 * 1024 + 1))).status, 413)

  const uploaded = await upload(uploadPath)
  assert.equal(uploaded.status, 201)
  const version = await uploaded.json()
  assert.equal(version.version, 3)
  assert.equal(version.indexStatus, 'indexado')
  assert.equal((await upload(uploadPath)).status, 409)
  assert.equal((await upload(`${route}?base=${version.id}&desde=${future}-02-01`)).status, 409)
  const stored = await db.query('SELECT bytes FROM lexinorma_private.contratos_pdf WHERE id_documento = $1', [version.id])
  assert.deepEqual(Buffer.from(stored.rows[0].bytes), pdf)
  await db.exec('SET ROLE anon')
  await assert.rejects(db.query('SELECT bytes FROM lexinorma_private.contratos_pdf'), { code: '42501' })
  await db.exec('RESET ROLE')

  const docPath = `/expedientes/DEMO-001/documentos/${version.id}`
  const document = await (await request(docPath, { cookie: maria })).json()
  assert.deepEqual(document.history.map(item => item.version), [3, 2, 1])
  assert.equal(document.history[1].validUntil, `${future - 1}-12-31`)
  assert.equal(document.sections[0].page, 2)
  assert.deepEqual(document.sections.map(({ number, page }) => [number, page]), [['4', 2], ['5', 3], ['6', 4], ['7', 5]])
  assert.equal((await request(docPath, { cookie: diego })).status, 404)

  const detect = (adenda, cookie = staff) => request('/juridico/DEMO-001/contradicciones', {
    method: 'POST', cookie, address: '192.0.2.20', body: { fecha: starts, adenda },
  })
  const payment = 'El pago se realizará dentro de 15 días naturales desde la recepción de la factura.'
  const delivery = 'La entrega se realizará dentro de 10 días naturales desde la recepción de la orden de compra.'
  const conflict = await (await detect(payment)).json()
  assert.equal(conflict.semaforo, 'rojo')
  assert.equal(conflict.criterio, 'pago')
  assert.equal(conflict.cita.clausula, '6')
  assert.match(conflict.sugerencia, /30 días/)
  const agreement = await (await detect(delivery)).json()
  assert.equal(agreement.semaforo, 'verde', agreement.mensaje)
  assert.equal(agreement.cita.clausula, '7')
  const ambiguity = await (await detect(payment.replace('naturales', 'hábiles'))).json()
  assert.equal(ambiguity.semaforo, 'amarillo')
  assert.equal(ambiguity.cita, undefined)
  assert.equal((await detect(payment, maria)).status, 403)

  async function consult(fecha) {
    const response = await request('/juridico/DEMO-001/consulta', { cookie: maria, method: 'POST',
      body: { fecha, pregunta: '¿Cuántos días de preaviso exige el contrato vigente?' } })
    assert.equal(response.status, 200)
    return response.json()
  }

  assert.equal((await consult('2026-05-31')).dias, 10)
  assert.equal((await consult(`${future - 1}-12-31`)).dias, 30)
  const mixedRequest = {
    method: 'POST', cookie: maria,
    body: { fecha: starts, pregunta: '¿Cuántos días de preaviso exige el contrato vigente? ¿Qué dice el artículo 28 del Código de Trabajo?' },
  }
  const mixedResponse = await request('/juridico/DEMO-001/consulta', mixedRequest)
  assert.equal(mixedResponse.status, 200)
  const mixed = await mixedResponse.json()
  assert.equal(mixed.dias, 45)
  assert.equal(mixed.estado, 'respuesta_parcial')
  assert.equal(mixed.respaldo, 'parcial')
  assert.match(mixed.sin_respaldo[0], /artículo 28/)
  assert.equal(mixed.cita.version, 3)
  assert.equal(mixed.afirmaciones[0].cita.id, mixed.cita.id)
  assert.deepEqual(mixed.referencias_normativas.map(reference => reference.id), ['2-28'])
  assert.equal((await request('/juridico/DEMO-001/consulta', { ...mixedRequest, cookie: diego })).status, 404)

  const openQuestion = {
    ...mixedRequest, address: '192.0.2.21',
    body: { ...mixedRequest.body, pregunta: '¿Qué dice sobre comunicaciones e indemnización especial?' },
  }
  const partial = await (await request('/juridico/DEMO-001/consulta', openQuestion)).json()
  assert.equal(partial.estado, 'respuesta_parcial')
  assert.equal(partial.cita.clausula, '5')
  assert.equal(partial.cita.version, 3)
  assert.deepEqual(partial.sin_respaldo, ['Indemnización especial.'])
  assert.equal(ragInputs[0].length, 1)
  assert.equal((await request('/juridico/DEMO-001/consulta', { ...openQuestion, cookie: diego })).status, 404)
  assert.equal(ragInputs.length, 1)

  const normativeOpen = await request('/juridico/DEMO-001/consulta', {
    ...mixedRequest, address: '192.0.2.45',
    body: { ...mixedRequest.body, pregunta: '¿Cómo convoca una cooperativa una asamblea mediante aviso digital?' },
  })
  assert.equal(normativeOpen.status, 200)
  const normativeAnswer = await normativeOpen.json()
  assert.equal(normativeAnswer.estado, 'respuesta_con_cita')
  assert.equal(normativeAnswer.afirmaciones[0].cita.origen, 'normativa')
  assert.equal(normativeAnswer.afirmaciones[0].cita.id, 'norma:4179:50')
  assert.equal(normativeAnswer.afirmaciones[0].cita.estado_normativo, 'vigente')
  assert.equal(normativeAnswer.afirmaciones[0].cita.fuente_url, 'https://example.test/ley-4179')
  assert.equal(normativeRagInputs.length, 1)
  assert.ok(normativeRagInputs[0][0].etiqueta.includes('Estado vigente'))
  assert.ok(normativeRagInputs[0][0].etiqueta.includes('Fuente https://example.test/ley-4179'))
  assert.deepEqual(normativeAnswer.trazabilidad.fragmentos.map(fragment => fragment.origen), ['normativa'])
  const normativeRagLog = await db.query(
    'SELECT contexto_rag_ids FROM public.bitacoras_agentes WHERE id_bitacora = $1', [normativeAnswer.folio],
  )
  assert.deepEqual(normativeRagLog.rows[0].contexto_rag_ids, ['norma:4179:50'])

  const openNormative = await request('/juridico/DEMO-001/consulta', {
    ...mixedRequest, address: '192.0.2.46',
    body: { ...mixedRequest.body, pregunta: '¿Qué dice el consentimiento informado sobre datos personales?' },
  })
  assert.equal(openNormative.status, 200)
  const openNormativeAnswer = await openNormative.json()
  assert.equal(openNormativeAnswer.modelo_ia, 'prueba:catalogo')
  assert.equal(openNormativeAnswer.afirmaciones[0].cita.id, 'norma:8968:5')
  assert.equal(openNormativeAnswer.afirmaciones[0].cita.origen, 'normativa')
  assert.equal(openNormativeAnswer.referencias_normativas, undefined)
  const openNormativeLog = await db.query(
    'SELECT contexto_rag_ids FROM public.bitacoras_agentes WHERE id_bitacora = $1', [openNormativeAnswer.folio],
  )
  assert.deepEqual(openNormativeLog.rows[0].contexto_rag_ids, ['norma:8968:5'])

  const normativeResponse = await request('/juridico/DEMO-001/consulta', {
    ...mixedRequest, body: { ...mixedRequest.body, pregunta: '¿Qué dice la Ley 8968, artículo 5?' },
  })
  assert.equal(normativeResponse.status, 200)
  const normative = await normativeResponse.json()
  const catalogSearch = await (await request('/normativa/buscar?ley=8968', { cookie: maria, address: '192.0.2.44' })).json()
  assert.equal(catalogSearch[0].fecha_extraccion, '2026-12-01')
  assert.equal(catalogSearch[0].extraccion_reciente, true)
  assert.equal(catalogSearch.find(row => row.id === '8969').extraccion_reciente, false)
  assert.equal(catalogSearch[0].fecha_verificacion, undefined)
  assert.equal(normative.estado, 'referencia_normativa')
  assert.equal(normative.cita, undefined)
  assert.deepEqual(normative.referencias_normativas.map(reference => reference.id), ['8968-5'])
  assert.equal(normative.referencias_normativas[0].catalogo, true)
  assert.equal(normative.referencias_normativas[0].quote,
    'El consentimiento informado protege los datos personales antes de iniciar el tratamiento.')
  assert.equal(normative.referencias_normativas[0].status, 'vigente')
  assert.equal(normative.referencias_normativas[0].extraccion_reciente, true)
  assert.equal(normative.referencias_normativas[0].source, 'https://example.test/ley-8968')
  const normativeLog = await db.query(
    'SELECT contexto_rag_ids FROM public.bitacoras_agentes WHERE id_bitacora = $1', [normative.folio],
  )
  assert.deepEqual(normativeLog.rows[0].contexto_rag_ids, ['norma:8968:5'])

  const absentResponse = await request('/juridico/DEMO-001/consulta', {
    ...mixedRequest, body: { ...mixedRequest.body, pregunta: '¿Qué dice la Ley 8968, artículo 999?' },
  })
  assert.equal(absentResponse.status, 200)
  const absent = await absentResponse.json()
  assert.equal(absent.estado, 'evidencia_insuficiente')
  assert.equal(absent.referencias_normativas, undefined)

  const answer = await consult(starts)
  assert.equal(answer.dias, 45)
  const citation = `/juridico/DEMO-001/citas/${answer.cita.id}?fecha=${starts}`
  const opened = await (await request(citation, { cookie: maria })).json()
  assert.equal(opened.pagina, 2)
  assert.equal(opened.hash_documento, createHash('sha256').update(pdf).digest('hex'))
  assert.equal(opened.texto, 'Cláusula 4. Para terminar el contrato, se exige un preaviso de 45 días.')
  assert.equal((await request(citation, { cookie: diego })).status, 404)
  const direct = await request('/juridico/DEMO-001/consulta', {
    cookie: maria, method: 'POST', body: { fecha: starts, pregunta: '¿Qué dice la cláusula 4?' },
  })
  assert.equal(direct.status, 200)
  const directAnswer = await direct.json()
  assert.equal(directAnswer.cita.id, answer.cita.id)
  assert.equal(directAnswer.trazabilidad.metodo, 'lectura_directa')
  assert.equal(directAnswer.trazabilidad.rol, 'Cliente')
  assert.deepEqual(directAnswer.trazabilidad.citados, [answer.cita.id])
  const extra = await login('extra')
  const { id: managedId } = (await (await request(management, { cookie: staff })).json())[0]
  const assignments = `${management}/${managedId}/colaboradores`
  const assign = (id, cookie = admin, method = 'PUT') => request(`${assignments}/${id}`, { cookie, method })
  assert.equal((await request(citation, { cookie: extra })).status, 404)
  assert.equal((await assign('5', staff)).status, 403)
  assert.equal((await assign('2')).status, 400)
  assert.equal((await assign('3')).status, 409)
  assert.equal((await assign('5')).status, 204)
  assert.equal((await assign('5')).status, 204)
  assert.deepEqual(await (await request(assignments, { cookie: admin })).json(), { colaboradores: ['5'] })
  assert.equal((await request(citation, { cookie: extra })).status, 200)
  assert.equal((await request(route, { cookie: extra })).status, 200)
  assert.deepEqual((await (await request('/agentes/expedientes', { cookie: extra })).json()).map(item => item.code), ['DEMO-001'])
  assert.equal((await assign('5', admin, 'DELETE')).status, 204)
  assert.equal((await request('/auth/session', { cookie: extra })).status, 200)
  assert.equal((await request(citation, { cookie: extra })).status, 404)
  assert.equal((await request(route, { cookie: extra })).status, 404)
  assert.deepEqual(await (await request(management, { cookie: extra })).json(), [])
  assert.equal((await request(citation, { cookie: staff })).status, 200)

  const missing = await upload(`${route}?base=${version.id}&desde=${future}-02-01`,
    staff, await readFile(new URL('../../output/pdf/contrato-demo-001-escaneado.pdf', import.meta.url)))
  assert.equal(missing.status, 201)
  const pending = await missing.json()
  assert.equal(pending.reviewReason, 'clausula_4_no_identificada')
  const publicationDate = `${future}-02-01`
  assert.equal((await consult(publicationDate)).cita.version, 3)
  const publication = `${route}/${pending.id}/publicar`
  const review = { texto: 'Cláusula 4. Para terminar el contrato, se exige un preaviso de 45 días.', pagina: 1, confirmar: true }
  const publish = (cookie, body = review, path = publication) => request(path, { cookie, method: 'POST', body })
  assert.equal((await publish(maria)).status, 403)
  assert.equal((await publish(staff, review, publication.replace('DEMO-001', 'DEMO-002'))).status, 404)
  assert.equal((await publish(staff, { ...review, confirmar: false })).status, 400)
  assert.equal((await publish(staff)).status, 200)
  assert.equal((await publish(staff)).status, 409)
  assert.equal((await consult(`${future}-01-31`)).cita.version, 3)
  const newAnswer = await consult(publicationDate)
  assert.equal(newAnswer.cita.version, 4)
  assert.equal(newAnswer.dias, 45)
  const newCitation = `/juridico/DEMO-001/citas/${newAnswer.cita.id}?fecha=${publicationDate}`
  const reviewedCitation = await request(newCitation, { cookie: maria })
  assert.equal(reviewedCitation.status, 200)
  assert.equal((await reviewedCitation.json()).texto, review.texto)
  assert.equal((await request(newCitation, { cookie: diego })).status, 404)
  const corrupt = await upload(`${route}?base=${pending.id}&desde=${future}-03-01`,
    staff, Buffer.from('%PDF-1.4\narchivo dañado'))
  assert.equal(corrupt.status, 201)
  const failed = await corrupt.json()
  assert.equal(failed.reviewReason, 'extraccion_fallida')
  const retry = (id, cookie = admin) => request(`${route}/${id}/reindexar`, { cookie, method: 'POST' })
  assert.equal((await retry(failed.id, maria)).status, 403)
  assert.equal((await retry(version.id)).status, 409)
  const retried = await retry(failed.id)
  assert.equal(retried.status, 200)
  assert.deepEqual(await retried.json(), failed)
  assert.equal((await consult(`${future}-03-01`)).dias, 45)

  await db.exec('ALTER TABLE lexinorma_private.contratos_pdf ADD CONSTRAINT simular_error CHECK (false) NOT VALID')
  const rolledBack = await upload(`${route}?base=${failed.id}&desde=${future}-04-01`,
    staff, selectablePdf(['Cláusula 4. Para terminar el contrato, se exige un preaviso de 60 días.']))
  assert.equal(rolledBack.status, 500)
  const counts = await db.query(`SELECT (SELECT count(*)::int FROM public.documentos) AS docs,
    (SELECT count(*)::int FROM lexinorma_private.contratos_pdf) AS files`)
  assert.deepEqual(counts.rows, [{ docs: 9, files: 3 }])

  await db.exec('ALTER TABLE lexinorma_private.contratos_pdf DROP CONSTRAINT simular_error')
  // Simulate a separate browser so format checks have their own HTTP rate-limit bucket.
  clientAddress = '192.0.2.2'
  const invoicePdf = selectablePdf([
    'Emisor: Proveedor de prueba',
    'Identificacion: 0000000002',
    'Numero de factura: EJEMPLO-102',
    'Fecha de emision: 01/06/2026',
    'Moneda: CRC',
    'Subtotal: 1.000,00',
    'Impuestos: 130.00',
    'Total: 1.130,00',
  ])
  const extraction = await request('/agentes/facturas/DEMO-001/extraer', {
    method: 'POST', body: invoicePdf, type: 'application/pdf', cookie: staff,
  })
  assert.equal(extraction.status, 200)
  assert.deepEqual((await extraction.json()).campos, {
    emisor: 'Proveedor de prueba', identificacion: '0000000002', numero: 'EJEMPLO-102',
    fecha: '2026-06-01', moneda: 'CRC', subtotal: '1000.00', impuestos: '130.00', total: '1130.00',
  })
  const partialInvoice = await request('/agentes/facturas/DEMO-001/extraer', {
    method: 'POST', body: selectablePdf(['Total: 113.00', 'Total: 103.00']), type: 'application/pdf', cookie: staff,
  })
  assert.equal(partialInvoice.status, 200)
  const partialFields = await partialInvoice.json()
  assert.equal(partialFields.campos.total, '')
  assert.equal(partialFields.campos.moneda, '')
  assert.match(partialFields.avisos[0], /total/)
  const docxType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  const docx = await readFile(new URL('./fixtures/contrato-minimo.docx', import.meta.url))
  const txt = Buffer.from('Cláusula 4. Para terminar el contrato, se exige un preaviso de 90 días.')
  const docxPath = `${route}?base=${failed.id}&desde=${future}-04-01`
  assert.equal((await upload(docxPath, staff, docx, { type: 'text/plain' })).status, 415)
  assert.equal((await upload(docxPath, staff, txt, { type: docxType })).status, 415)
  const newDocx = await upload(docxPath, staff, docx, { type: docxType })
  assert.equal(newDocx.status, 201)
  const wordVersion = await newDocx.json()
  assert.equal(wordVersion.indexStatus, 'indexado')
  const txtPath = `${route}?base=${wordVersion.id}&desde=${future}-05-01`
  const newTxt = await upload(txtPath, admin, txt, { type: 'text/plain' })
  assert.equal(newTxt.status, 201)
  const textVersion = await newTxt.json()
  assert.equal(textVersion.indexStatus, 'indexado')
  assert.equal((await upload(`${route}?base=${textVersion.id}&desde=${future}-06-01`, staff, txt, { type: 'text/plain' })).status, 409)
  const wordAnswer = await consult(`${future}-04-01`)
  const textAnswer = await consult(`${future}-05-01`)
  assert.equal(wordAnswer.cita.version, wordVersion.version)
  assert.equal(textAnswer.cita.version, textVersion.version)
  assert.equal(wordAnswer.cita.pagina, null)
  assert.equal(textAnswer.cita.pagina, null)
  const formats = await db.query(
    'SELECT formato FROM lexinorma_private.contratos_pdf WHERE id_documento IN ($1, $2) ORDER BY id_documento',
    [wordVersion.id, textVersion.id],
  )
  assert.deepEqual(formats.rows, [{ formato: 'docx' }, { formato: 'txt' }])

  const historyPath = `${route}/historial`
  const history = async () => {
    const result = await request(historyPath, { cookie: staff })
    assert.equal(result.status, 200)
    return result.json()
  }
  const changeValidity = (id, body, cookie = staff) => request(`${route}/${id}/vigencia`, { method: 'POST', cookie, body })
  const updatedDocs = await history()
  assert.equal(updatedDocs.find(item => item.id === wordVersion.id).status, 'sustituida')
  assert.equal(updatedDocs.find(item => item.id === wordVersion.id).validUntil, `${future}-04-30`)
  assert.equal((await request(historyPath, { cookie: maria })).status, 403)
  const effective = `${future}-04-15`
  const repeal = { accion: 'derogar', fecha: effective, confirmar: true }
  assert.equal((await changeValidity(wordVersion.id, repeal, maria)).status, 403)
  assert.equal((await changeValidity(wordVersion.id, { ...repeal, fecha: `${future}-05-10` })).status, 409)
  const repealed = await changeValidity(wordVersion.id, repeal)
  assert.equal(repealed.status, 200)
  assert.deepEqual(await repealed.json(), { id: wordVersion.id, status: 'derogada', validUntil: `${future}-04-14` })
  assert.equal((await history()).find(item => item.id === textVersion.id).validityAlert, 'hueco')
  const wordCitation = date => `/juridico/DEMO-001/citas/${wordAnswer.cita.id}?fecha=${date}`
  assert.equal((await request(wordCitation(`${future}-04-14`), { cookie: maria })).status, 200)
  assert.equal((await request(wordCitation(effective), { cookie: maria })).status, 404)
  await db.query('UPDATE public.documentos SET fecha_vigencia_fin = $2 WHERE id_documento = $1',
    [wordVersion.id, `${future}-05-02`])
  assert.equal((await history()).find(item => item.id === textVersion.id).validityAlert, 'solape')
  await db.query('UPDATE public.documentos SET fecha_vigencia_fin = $2 WHERE id_documento = $1',
    [wordVersion.id, `${future}-04-14`])
  const withdrawn = await changeValidity(textVersion.id, { accion: 'retirar', confirmar: true }, admin)
  assert.equal(withdrawn.status, 200)
  assert.equal((await withdrawn.json()).status, 'retirada')
  assert.equal((await history()).find(item => item.id === textVersion.id).indexStatus, 'retirado')
  const withdrawnCitation = `/juridico/DEMO-001/citas/${textAnswer.cita.id}?fecha=${future}-05-01`
  assert.equal((await request(withdrawnCitation, { cookie: maria })).status, 404)
  const documentPath = `/expedientes/DEMO-001/documentos/${textVersion.id}`
  assert.deepEqual((await (await request(documentPath, { cookie: maria })).json()).sections, [])

  const today = todayCR()
  const { rows: sources } = await db.query(
    `WITH versions AS (
       INSERT INTO public.documentos (id_expediente, titulo, categoria, version, fecha_vigencia_inicio,
         fecha_vigencia_fin, estado_vigencia, estado_indexacion, ruta_archivo, subido_por)
       SELECT id_expediente, 'Contrato para consulta histórica', 'contrato', v.number,
         $1::date - v.offset_days, CASE WHEN v.number = 1 THEN $1::date - 1 END, v.status, 'indexado',
         'fixture/rf32/' || v.number, id_cliente
       FROM public.expedientes CROSS JOIN (VALUES (1, 30, 'derogada'), (2, 0, 'vigente')) v(number, offset_days, status)
       WHERE codigo_caso = 'DEMO-001' RETURNING id_documento, version, fecha_vigencia_inicio
     ), fragments AS (
       INSERT INTO public.fragmentos_rag (id_documento, numero_seccion, contenido_texto)
       SELECT id_documento, '4', 'Cláusula 4. Texto de la versión ' || version FROM versions
       RETURNING id_documento, id_fragmento
     )
     SELECT v.id_documento, v.fecha_vigencia_inicio::text AS fecha, f.id_fragmento::text AS id
     FROM versions v JOIN fragments f USING (id_documento) ORDER BY v.version`,
    [today],
  )
  const [oldSource, currentSource] = sources
  const compare = (source, cookie = maria) =>
    request(`/juridico/DEMO-001/citas/${source.id}/vigencia-actual?fecha=${source.fecha}`, { cookie })
  const comparison = await compare(oldSource)
  assert.equal(comparison.status, 200)
  const current = await comparison.json()
  assert.equal(current.fecha, today)
  assert.equal(current.estado, 'derogada')
  assert.equal(current.documentoVigente.version, 2)
  assert.deepEqual(current.citaVigente, { id: currentSource.id, clausula: '4' })
  assert.equal((await (await compare(currentSource, staff)).json()).estado, 'vigente')
  assert.equal((await compare(oldSource, diego)).status, 404)
  assert.equal((await compare(oldSource, extra)).status, 404)
  assert.equal((await compare({ ...oldSource, fecha: today })).status, 404)
  await db.query(
    `UPDATE public.documentos SET fecha_vigencia_fin = $2 WHERE id_documento = $1`, [oldSource.id_documento, today],
  )
  assert.equal((await (await compare(oldSource)).json()).solape, true)
  await db.query(
    `UPDATE public.documentos SET fecha_vigencia_fin = $2::date - 1 WHERE id_documento = $1`, [oldSource.id_documento, today],
  )
  await db.query(
    `UPDATE public.documentos SET estado_vigencia = 'retirada', estado_indexacion = 'retirado' WHERE id_documento = $1`,
    [currentSource.id_documento],
  )
  const withoutReplacement = await (await compare(oldSource)).json()
  assert.equal(withoutReplacement.estado, 'derogada')
  assert.equal(withoutReplacement.documentoVigente, null)
  assert.equal(withoutReplacement.citaVigente, null)
  clientAddress = '192.0.2.1'

  const managed = async cookie => (await request(management, { cookie })).json()
  assert.equal((await request(management, { cookie: maria })).status, 403)
  const assigned = await managed(staff)
  assert.deepEqual(assigned.map(item => item.code), ['DEMO-001'])
  const [one, two] = await managed(admin)
  const update = (record, cookie, fields = {}, options = {}) => request(`${management}/${record.id}`, {
    cookie, method: 'PUT', body: { codigo: record.code, titulo: record.title, descripcion: record.description,
      estado: 'En trámite', ...fields }, ...options,
  })
  assert.equal((await update(two, staff)).status, 404)
  assert.equal((await update(one, staff, { cliente: '2' })).status, 403)
  assert.equal((await update(one, admin, { codigo: two.code })).status, 409)
  assert.equal((await update(one, staff, {}, { source: 'https://example.test' })).status, 403)
  const changed = await update(one, staff, { titulo: 'Contrato en trámite' })
  assert.equal(changed.status, 200)
  assert.equal((await changed.json()).status, 'En trámite')
  const reassigned = await update(two, admin, { codigo: 'DEMO-002-NUEVO', cliente: '1', colaborador: '3' })
  assert.equal(reassigned.status, 200)
  assert.equal((await request('/expedientes/DEMO-002-NUEVO', { cookie: diego })).status, 404)
  assert.equal((await request('/expedientes/DEMO-002-NUEVO', { cookie: maria })).status, 200)
  assert.equal((await update(one, staff, { estado: 'Cerrado' })).status, 200)
  assert.equal((await update(one, admin)).status, 409)
  assert.equal((await upload(uploadPath)).status, 409)
  assert.equal((await request('/expedientes/DEMO-001', { cookie: maria })).status, 200)

  const portal = '/gestion/acceso/bloqueos'
  const mariaEmail = 'maria@example.test'
  for (let index = 0; index < 5; index++) {
    const denied = await request('/auth/login', {
      method: 'POST', body: { email: mariaEmail, password: 'incorrecta' },
    })
    assert.equal(denied.status, 401)
  }
  const accounts = createAccounts(pool)
  const account = await accounts.findByEmail(mariaEmail)
  assert.equal(await accounts.recordLoginAttempt(account.id_usuario, account.password_hash, true), false)
  assert.equal((await request(portal, { cookie: staff })).status, 403)
  const lockedResponse = await request(portal, { cookie: admin })
  assert.equal(lockedResponse.status, 200)
  const [locked] = await lockedResponse.json()
  assert.equal(locked.correo, mariaEmail)
  const unlock = `${portal}/${locked.id}/desbloquear`
  assert.equal((await request(unlock, { cookie: staff, method: 'POST' })).status, 403)
  assert.equal((await request(unlock, { cookie: admin, method: 'POST', source: 'https://example.test' })).status, 403)
  assert.equal((await request(unlock, { cookie: admin, method: 'POST' })).status, 204)
  assert.equal((await request(unlock, { cookie: admin, method: 'POST' })).status, 404)
  await login('maria')
  await db.query(
    "UPDATE public.usuarios SET acceso_bloqueado_hasta = clock_timestamp() - interval '1 second' WHERE id_usuario = $1",
    [account.id_usuario],
  )
  assert.equal(await accounts.recordLoginAttempt(account.id_usuario, account.password_hash, true), true)
  const audit = await db.query('SELECT accion, id_actor IS NOT NULL AS manual FROM lexinorma_private.bitacora_seguridad ORDER BY id_evento')
  assert.deepEqual(audit.rows, [
    { accion: 'bloqueo_acceso', manual: false },
    { accion: 'desbloqueo_manual', manual: true },
    { accion: 'desbloqueo_por_expiracion', manual: false },
  ])
})
