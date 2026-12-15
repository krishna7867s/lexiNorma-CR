import assert from 'node:assert/strict'
import test from 'node:test'
import {
  announcement,
  confirmInvoice,
  convert,
  privacy,
  readInvoice,
  report,
  saveAnnouncement,
  sendTicket,
  submitTicket,
} from '../../src/services/agentOperations.js'
import { legalOperation, openCitation } from '../../src/services/legalEvidence.js'
import { consultNormativa } from '../../src/services/normativeConsultation.js'
import { normativeFragmentIsFresh } from '../../src/services/normativeReferences.js'
import { todayCR } from '../../src/services/agentAccess.js'

const clause4 = {
  id: '12',
  clausula: '4',
  texto: 'Cláusula 4. Para terminar el contrato, se exige un preaviso de 30 días.',
  documento: 'Contrato de servicios',
  version: 2,
  desde: '2026-06-01',
  hasta: null,
}

test('legalOperation soporta preaviso determinista, abstención y RAG con IA simulada', async () => {
  let storedPromptHash = 'unset'
  const mockDb = {
    async query(sql, params) {
      if (sql.includes('FROM public.expedientes')) return { rows: [{ id_expediente: 1, id_cliente: 10 }] }
      if (sql.includes("numero_seccion = '4'")) return { rows: [clause4] }
      if (sql.includes('ts_rank')) return { rows: [clause4] }
      if (sql.includes('INSERT INTO public.bitacoras_agentes')) {
        storedPromptHash = params[8]
        return { rows: [{ folio: '99' }] }
      }
      return { rows: [] }
    },
  }
  const actor = { userId: '10', role: 'Cliente' }

  const fixed = await legalOperation(mockDb, actor, 'DEMO-001', {
    pregunta: '¿Cuántos días de preaviso exige el contrato vigente?',
    fecha: '2026-07-01',
  }, false, { isConfigured: () => false })
  assert.equal(fixed.estado, 'respuesta_con_cita')
  assert.equal(fixed.dias, 30)
  assert.equal(fixed.folio, '99')
  assert.equal(storedPromptHash, null)

  const mockAi = {
    isConfigured: () => true,
    async generateJson(prompt) {
      if (prompt) {
        assert.match(prompt.systemPrompt, /titular del expediente/)
        assert.equal(JSON.parse(prompt.userPrompt).fragmentos[0].etiqueta, '[Contrato de servicios | Cláusula 4 | Versión 2]')
      }
      return { provider: 'gemini', model: 'gemini-2.5-flash', promptHash: 'a'.repeat(64), data: {
        afirmaciones: [{ texto: 'El contrato exige 30 días.', citaId: '12', extracto: 'se exige un preaviso de 30 días.' }],
        sin_respaldo: [],
      } }
    },
  }
  const openRag = await legalOperation(mockDb, actor, 'DEMO-001', {
    pregunta: '¿Cómo se termina este contrato?',
    fecha: '2026-07-01',
  }, false, mockAi)
  assert.equal(openRag.estado, 'respuesta_con_cita')
  assert.equal(openRag.cita.id, '12')
  assert.equal(openRag.modelo_ia, 'gemini:gemini-2.5-flash')
  assert.equal(openRag.afirmaciones[0].extracto, 'se exige un preaviso de 30 días.')
  assert.equal(openRag.trazabilidad.metodo, 'modelo_con_fuentes')
  assert.equal(openRag.trazabilidad.rol, 'Cliente')
  assert.equal(openRag.trazabilidad.hash_prompt, 'a'.repeat(64))
  assert.equal(storedPromptHash, 'a'.repeat(64))
  assert.deepEqual(openRag.trazabilidad.citados, ['12'])
  assert.equal('texto' in openRag.trazabilidad.fragmentos[0], false)

  const maskedOrInvented = await legalOperation(mockDb, actor, 'DEMO-001', {
    pregunta: '¿Cómo se termina el contrato y qué penalidad aplica?',
    fecha: '2026-07-01',
  }, false, {
    isConfigured: () => true,
    async generateJson() {
      const original = await mockAi.generateJson()
      original.data.afirmaciones.push(
        { texto: 'Se paga una multa.', citaId: '12', extracto: 'El pago de una multa es obligatorio.' },
        { texto: 'Se requieren dos avisos.', citaId: '99', extracto: 'se exige un preaviso de 30 días.' },
      )
      original.data.sin_respaldo = ['Penalidad por terminación.']
      return original
    },
  })
  assert.equal(maskedOrInvented.estado, 'respuesta_parcial')
  assert.equal(maskedOrInvented.respaldo, 'parcial')
  assert.deepEqual(maskedOrInvented.afirmaciones.map(item => item.cita.id), ['12'])
  assert.ok(maskedOrInvented.sin_respaldo.includes('Penalidad por terminación.'))

  const emptyDb = {
    async query(sql) {
      if (sql.includes('FROM public.expedientes')) return { rows: [{ id_expediente: 1, id_cliente: 10 }] }
      if (sql.includes('INSERT INTO public.bitacoras_agentes')) return { rows: [{ folio: '100' }] }
      return { rows: [] }
    },
  }
  const abstained = await legalOperation(emptyDb, actor, 'DEMO-001', {
    pregunta: '¿Cuál es la penalidad por terminación anticipada?',
    fecha: '2026-07-01',
  }, false, mockAi)
  assert.equal(abstained.estado, 'evidencia_insuficiente')
  assert.equal(abstained.mensaje, 'Evidencia documental insuficiente.')

  const notFoundCitation = await openCitation(emptyDb, actor, 'DEMO-001', '2026-07-01', '12')
  assert.equal(notFoundCitation, undefined)
})

test('El detector compara plazos localmente y guarda solo el pasaje mínimo', async () => {
  const logged = []
  const mockDb = {
    async query(sql, params) {
      if (sql.includes('FROM public.expedientes')) return { rows: [{ id_expediente: 1, id_cliente: 10 }] }
      if (sql.includes("numero_seccion = '4'")) return { rows: [clause4] }
      if (sql.includes('INSERT INTO public.bitacoras_agentes')) {
        logged.push(params)
        return { rows: [{ folio: '101' }] }
      }
      return { rows: [] }
    },
  }
  const staff = { userId: '2', role: 'Colaborador' }
  const ai = { isConfigured: () => true, generateJson() { assert.fail('El detector no debe invocar IA externa.') } }
  const conflict = await legalOperation(mockDb, staff, 'DEMO-001', {
    adenda: 'María Apellido, cédula 1-2345-6789, propone un preaviso de 10 días.',
    fecha: '2026-07-01',
  }, true, ai)
  assert.equal(conflict.semaforo, 'rojo')
  assert.equal(conflict.estado, 'pendiente_revision')
  assert.equal(conflict.pasaje_adenda, 'preaviso de 10 días')
  assert.equal(conflict.cita.id, clause4.id)
  assert.doesNotMatch(JSON.stringify(logged), /María|Apellido|1-2345-6789/)
  const agrees = await legalOperation(mockDb, staff, 'DEMO-001', {
    adenda: 'La adenda exige 30 días de preaviso.', fecha: '2026-07-01',
  }, true, ai)
  assert.equal(agrees.semaforo, 'verde')
  const conditional = await legalOperation(mockDb, staff, 'DEMO-001', {
    adenda: 'La adenda propone un preaviso de 30 días salvo acuerdo escrito.', fecha: '2026-07-01',
  }, true, ai)
  assert.equal(conditional.semaforo, 'amarillo')
  assert.equal(conditional.sugerencia, undefined)
})

test('La consulta normativa general cita fragmentos recientes y se abstiene ante un catálogo viejo', async () => {
  const fragment = {
    id: 'norma:8968:1', catalog_id: '8968', numero_ley: '8968', documento: 'Ley de Protección de la Persona frente al Tratamiento de sus Datos Personales',
    clausula: 'Artículo 5', version: 'SCIJ 8968', texto: 'Artículo 5. El responsable deberá informar previamente a las personas titulares sobre la finalidad de la recolección de datos.',
    contenido_recortado: false, origen: 'normativa', estado_normativo: 'vigente', fuente_url: 'https://sinalevi.go.cr/',
    fecha_extraccion: todayCR(), rank: 1,
  }
  assert.equal(normativeFragmentIsFresh(fragment), true)
  assert.equal(normativeFragmentIsFresh(fragment, '2026-12-15'), true)
  assert.equal(normativeFragmentIsFresh({ ...fragment, fecha_extraccion: '2026-10-13' }, '2026-12-15'), false)
  assert.equal(normativeFragmentIsFresh({ ...fragment, fecha_extraccion: '2027-01-01' }, '2026-12-15'), false)

  const mockDb = {
    async query(sql, params) {
      if (sql.includes('FROM public.catalogo_leyes')) return { rows: [fragment] }
      if (sql.includes('INSERT INTO public.bitacoras_agentes')) return { rows: [{ folio: '880' }] }
      return { rows: [] }
    },
  }
  let freshAiCalled = false
  const ai = {
    isConfigured: () => true,
    async generateJson({ systemPrompt, userPrompt }) {
      freshAiCalled = true
      assert.match(systemPrompt, /únicamente usando los fragmentos de SINALEVI/)
      const payload = JSON.parse(userPrompt)
      assert.equal(payload.fragmentos.length, 1)
      return { provider: 'deepseek', model: 'deepseek-flash', promptHash: 'b'.repeat(64), data: {
        afirmaciones: [{ texto: 'Debe informarse la finalidad antes de recolectar datos.', citaId: fragment.id,
          extracto: 'informar previamente a las personas titulares sobre la finalidad de la recolección de datos' }],
        sin_respaldo: [],
      } }
    },
  }
  const answered = await consultNormativa(mockDb, { userId: '12', role: 'Auditor' }, {
    pregunta: '¿Qué debe informar el responsable sobre la recolección de datos?',
  }, ai)
  assert.equal(freshAiCalled, true)
  assert.equal(answered.estado, 'respuesta_con_cita')
  assert.equal(answered.afirmaciones[0].cita.id, fragment.id)
  assert.equal(answered.trazabilidad.rol, 'Auditor')
  assert.equal(answered.trazabilidad.hash_prompt, 'b'.repeat(64))
  assert.equal(answered.folio, '880')

  let called = false
  const stale = await consultNormativa({
    async query(sql) {
      if (sql.includes('FROM public.catalogo_leyes')) return { rows: [{ ...fragment, fecha_extraccion: '2000-01-01' }] }
      if (sql.includes('INSERT INTO public.bitacoras_agentes')) return { rows: [{ folio: '881' }] }
      return { rows: [] }
    },
  }, { userId: '12', role: 'Cliente' }, { pregunta: '¿Qué regula la ley sobre privacidad?' }, {
    isConfigured: () => true,
    async generateJson() { called = true; return null },
  })
  assert.equal(stale.estado, 'catalogo_desactualizado')
  assert.equal(called, false)
  assert.equal(stale.fuentes.length, 1)
  assert.match(stale.mensaje, /No voy a generar una respuesta/)
})

test('agentOperations cubre los 6 agentes operativos con BD y respuestas IA simuladas', async () => {
  const mockDb = {
    async query(sql, params) {
      if (sql.includes('FROM public.expedientes')) return { rows: [{ id_expediente: 1, id_cliente: 10 }] }
      if (sql.includes('INSERT INTO public.proveedores_clientes_hacienda')) return { rows: [{ id_entidad: 5 }] }
      if (sql.includes('SELECT id_factura')) return { rows: [] }
      if (sql.includes('SELECT f.id_factura')) {
        return {
          rows: [{
            id: '77', emisor: 'Proveedor Prueba', numero: 'F-1', moneda: 'USD',
            subtotal: '100.00', impuestos: '13.00', total: '113.00',
            estado: 'borrador', validacion: 'encontrado', fuente_validacion: 'Hacienda',
            tasa: '510.7500', total_crc: '57714.75', fecha_tasa: '2026-06-01', fuente_tasa: 'Hacienda',
          }],
        }
      }
      if (sql.includes('UPDATE public.facturas')) return { rows: [{ id: '77', estado: 'confirmada' }] }
      if (sql.includes('round($1::numeric')) return { rows: [{ usd: '113.00', crc: '57714.75' }] }
      if (sql.includes('INSERT INTO public.tickets_consultas')) {
        return { rows: [{ id: '8', asunto: params[2], estado: 'nuevo', respuesta_enviada: null, prioridad: 'alta', categoria: 'facturacion', respuesta_sugerida_ia: params[6] }] }
      }
      if (sql.includes('UPDATE public.tickets_consultas')) return { rows: [{ id: '8', asunto: 'Cobro', estado: 'respondido', respuesta_enviada: params[2] }] }
      if (sql.includes('facturas_confirmadas')) return { rows: [{ facturas_confirmadas: 2, total_confirmado_crc: '115429.50', tickets_recibidos: 1, tickets_respondidos: 1 }] }
      if (sql.includes('INSERT INTO public.comunicados')) return { rows: [{ id: '3', texto: params[1], estado: 'borrador' }] }
      if (sql.includes('UPDATE public.comunicados')) return { rows: [{ id: '3', texto: params[2], estado: params[3] }] }
      return { rows: [] }
    },
  }

  const providers = {
    simulated: false,
    hacienda: async () => ({ estado: 'encontrado', fuente: 'Hacienda' }),
    exchangeFor: async () => ({ fecha: '2026-06-01', compra: '500.2500', venta: '510.7500', fuente: 'Hacienda' }),
  }
  const ai = {
    isConfigured: () => true,
    generateText: async () => ({ text: 'Resumen IA simulado.', provider: 'gemini', model: 'gemini-2.5-flash' }),
    generateJson: async () => ({
      provider: 'gemini',
      model: 'gemini-2.5-flash',
      data: {
        categoria: 'facturacion',
        prioridad: 'alta',
        respuesta_sugerida: 'Borrador IA de respuesta.',
        hallazgos: [{ campo: 'Biometría', revision: 'Requiere consentimiento expreso.' }],
        frases: [
          { indicador: 'facturas_confirmadas', texto: 'Se confirmaron [[valor]] facturas.' },
          { indicador: 'total_confirmado_crc', texto: 'El total subió 99% hasta [[valor]].' },
          { indicador: 'tickets_recibidos', texto: 'Se recibieron [[valor]] y luego [[valor]].' },
          { indicador: 'ingreso_inventado', texto: 'El ingreso llegó a [[valor]].' },
        ],
      },
    }),
  }

  const staff = { userId: '2', role: 'Colaborador' }
  const inv = await readInvoice(mockDb, staff, {
    expediente: 'DEMO-001', emisor: 'Proveedor Prueba', identificacion: '3101123456',
    numero: 'F-1', fecha: '2026-06-01', moneda: 'USD', subtotal: '100.00', impuestos: '13.00', total: '113.00',
  }, providers, { aiClient: ai })
  assert.equal(inv.estado, 'borrador')
  assert.equal(inv.analisis_ia, 'Resumen IA simulado.')

  const confirmed = await confirmInvoice(mockDb, staff, {
    expediente: 'DEMO-001', id: '77', confirmar: true, comentario: 'Importes y comprobante revisados.',
  }, providers)
  assert.equal(confirmed.estado, 'confirmada')

  const conv = await convert(mockDb, providers, { monto: '113.00', operacion: 'venta', fecha: '2026-06-01' }, ai)
  assert.equal(conv.crc, '57714.75')
  assert.equal(conv.nota_ia, 'Resumen IA simulado.')

  const ticket = await submitTicket(mockDb, staff, { expediente: 'DEMO-001', asunto: 'Duda', mensaje: 'Detalle' }, ai)
  assert.equal(ticket.respuesta_sugerida_ia, 'Borrador IA de respuesta.')
  assert.equal((await sendTicket(mockDb, staff, { expediente: 'DEMO-001', id: '8', respuesta: 'Listo', confirmar: true })).estado, 'respondido')

  const reportAi = {
    ...ai,
    async generateJson(request) {
      const payload = JSON.parse(request.userPrompt)
      assert.deepEqual(Object.keys(payload).sort(), ['desde', 'hasta', 'indicadores'])
      assert.deepEqual(payload.indicadores.map(item => item.valor), [2, '115429.50', 1, 1])
      assert.equal(payload.indicadores.every(item => Object.keys(item).sort().join(',') === 'etiqueta,id,unidad,valor'), true)
      return ai.generateJson()
    },
  }
  const rep = await report(mockDb, { desde: '2026-06-01', hasta: '2026-06-30' }, reportAi)
  assert.deepEqual(rep.observaciones[0], { indicador: 'facturas_confirmadas', texto: 'Se confirmaron 2 facturas.' })
  assert.match(rep.resumen_ejecutivo, /CRC 115429\.50/)
  assert.doesNotMatch(rep.resumen_ejecutivo, /99%|luego|ingreso/)

  const priv = await privacy({ formulario: 'Persona Ficticia: cédula 1-2345-6789 y huella dactilar' }, {
    isConfigured: () => true, generateJson() { assert.fail('El texto de privacidad debe revisarse localmente.') },
  })
  assert.ok(priv.hallazgos.some(item => item.campo === 'Identificación'))
  assert.ok(priv.hallazgos.some(item => item.campo === 'Biometría'))
  assert.equal(priv.hallazgos.find(item => item.id === 'biometria').nivel, 'alto')
  assert.equal(priv.hallazgos.every(item => item.riesgo && item.revision &&
    item.fuentes.every(id => priv.referencias.some(source => source.id === id))), true)
  assert.equal(priv.referencias.some(item => item.tipo === 'politica' && item.url === '/privacidad#seccion-4'), true)
  assert.doesNotMatch(JSON.stringify(priv), /Persona Ficticia|1-2345-6789/)
  const noFindings = await privacy({ formulario: 'Tema elegido para la actividad' })
  assert.equal(noFindings.estado, 'revisión humana')
  assert.deepEqual(noFindings.hallazgos, [])

  const draft = await announcement(mockDb, staff, {
    tema: 'Cierre', audiencia: 'clientes', contexto: 'cierre temporal de Persona Ficticia, expediente EXP-989',
  }, { isConfigured: () => true, generateJson() { assert.fail('La referencia al expediente no debe enviarse a IA.') } })
  assert.equal(draft.estado, 'borrador')
  assert.match(draft.texto, /horario de atención/)
  assert.doesNotMatch(draft.texto, /Persona Ficticia|EXP-989/)
  const generated = await announcement(mockDb, staff, {
    tema: 'Mantenimiento', audiencia: 'Clientes', contexto: 'El portal vuelve a abrir el lunes.',
  }, {
    isConfigured: () => true,
    async generateJson({ userPrompt }) {
      assert.equal(JSON.parse(userPrompt).contexto, 'El portal vuelve a abrir el lunes.')
      return { data: { titulo: 'Reapertura del portal', cuerpo: 'El portal vuelve a abrir el lunes.' } }
    },
  })
  assert.equal(generated.estado, 'borrador')
  assert.match(generated.texto, /Reapertura del portal/)
  await assert.rejects(saveAnnouncement(mockDb, staff, { id: '3', texto: 'Caso DEMO-001' }), { status: 400 })
  await assert.rejects(saveAnnouncement(mockDb, staff, { id: '3', texto: 'Final', confirmar: true }), { status: 400 })
  assert.equal((await saveAnnouncement(mockDb, staff, {
    id: '3', texto: 'Final', confirmar: true, comentario: 'Texto revisado.',
  })).estado, 'aprobado')
})
