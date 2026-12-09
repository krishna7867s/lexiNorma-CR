import { field } from './agentAccess.js'
import { GOVERNANCE_VERSION } from './governanceDocs.js'

const law = 'https://www.tse.go.cr/pdf/normativa/leydeprotecciondelapersona.pdf'
const sources = {
  'ley-5': { tipo: 'ley', titulo: 'Ley N.º 8968 · Artículo 5', detalle: 'Información previa y consentimiento', url: law + '#page=4' },
  'ley-6': { tipo: 'ley', titulo: 'Ley N.º 8968 · Artículo 6', detalle: 'Calidad y adecuación a la finalidad', url: law + '#page=5' },
  'ley-9': { tipo: 'ley', titulo: 'Ley N.º 8968 · Artículo 9', detalle: 'Categorías particulares de datos', url: law + '#page=8' },
  'ley-10': { tipo: 'ley', titulo: 'Ley N.º 8968 · Artículo 10', detalle: 'Seguridad de los datos', url: law + '#page=10' },
  'ley-14': { tipo: 'ley', titulo: 'Ley N.º 8968 · Artículo 14', detalle: 'Transferencia de datos personales', url: law + '#page=11' },
  'politica-2': { tipo: 'politica', titulo: 'Política interna · Finalidad del tratamiento', detalle: 'LexiNorma CR · Versión ' + GOVERNANCE_VERSION, url: '/privacidad#seccion-2' },
  'politica-3': { tipo: 'politica', titulo: 'Política interna · Compartición con terceros', detalle: 'LexiNorma CR · Versión ' + GOVERNANCE_VERSION, url: '/privacidad#seccion-3' },
  'politica-4': { tipo: 'politica', titulo: 'Política interna · Seguridad y conservación', detalle: 'LexiNorma CR · Versión ' + GOVERNANCE_VERSION, url: '/privacidad#seccion-4' },
}

const rules = [
  {
    id: 'identificacion', campo: 'Identificación', nivel: 'medio',
    pattern: /\b(?:cedula|identificacion|pasaporte|dimex)\b/u,
    riesgo: 'Pedir un identificador oficial puede ser excesivo para una consulta inicial.',
    revision: 'Documentá por qué hace falta. Si un folio interno es suficiente, usalo en el formulario.',
    fuentes: ['ley-6', 'politica-2'],
  },
  {
    id: 'ingresos', campo: 'Ingresos', nivel: 'medio',
    pattern: /\b(?:ingresos?|salarios?|sueldo|pension|patrimonio)\b/u,
    riesgo: 'El dato económico puede revelar información sobre la situación de la persona.',
    revision: 'Si el importe exacto es innecesario, eliminá el campo o pedí un rango adecuado al trámite.',
    fuentes: ['ley-6', 'ley-9', 'politica-2'],
  },
  {
    id: 'salud', campo: 'Salud', nivel: 'alto',
    pattern: /\b(?:salud|diagnosticos?|historia clinica|expediente medico|medicamentos?|discapacidad)\b/u,
    riesgo: 'El formulario podría recopilar datos de salud, sujetos a un tratamiento especial.',
    revision: 'Antes de habilitar el campo, revisá si corresponde una excepción aplicable. Restringí el acceso si la recopilación procede.',
    fuentes: ['ley-9', 'ley-10', 'politica-4'],
  },
  {
    id: 'biometria', campo: 'Biometría', nivel: 'alto',
    pattern: /\b(?:huellas? dactilar(?:es)?|biometria|biometric[oa]s?|reconocimiento facial)\b/u,
    riesgo: 'El dato puede usarse para identificar a una persona de forma unívoca.',
    revision: 'Evaluá una alternativa menos invasiva y documentá la finalidad y los controles de acceso.',
    fuentes: ['ley-6', 'ley-10', 'politica-4'],
  },
  {
    id: 'domicilio', campo: 'Domicilio', nivel: 'medio',
    pattern: /\b(?:domicilio|direccion residencial|direccion exacta|direccion postal)\b/u,
    riesgo: 'Pedir la dirección exacta puede revelar más información de la necesaria.',
    revision: 'Si solo hace falta ubicar el servicio, usá provincia o cantón. Para coordinar una respuesta, considerá un medio de contacto.',
    fuentes: ['ley-6', 'politica-2'],
  },
  {
    id: 'contacto', campo: 'Datos de contacto', nivel: 'medio',
    pattern: /\b(?:correo|telefono|celular|email)\b|[^\s@]+@[^\s@]+\.[a-z]{2,}/u,
    riesgo: 'El medio de contacto podría quedar asociado a una finalidad distinta de la informada.',
    revision: 'Pedí solo el medio que se usará e indicá para qué se solicita y quién podrá consultarlo.',
    fuentes: ['ley-5', 'ley-6', 'politica-2'],
  },
  {
    id: 'banca', campo: 'Datos bancarios', nivel: 'alto',
    pattern: /\b(?:iban|cuenta bancaria|numero de tarjeta|clabe)\b/u,
    riesgo: 'Exponer los datos bancarios en un formulario general amplía el acceso a información financiera.',
    revision: 'Separá la captura bancaria del formulario general y limitá el acceso al personal autorizado.',
    fuentes: ['ley-6', 'ley-10', 'politica-4'],
  },
  {
    id: 'terceros', campo: 'Compartición con terceros', nivel: 'alto',
    pattern: /\b(?:compartir|enviar|transferir|ceder|remitir)(?: los datos| la informacion)? a terceros\b|\bacceso publico\b/u,
    riesgo: 'La información podría difundirse fuera de su finalidad o de los destinatarios informados.',
    revision: 'Antes de compartir los datos, verificá los destinatarios y la autorización o excepción que corresponda.',
    fuentes: ['ley-5', 'ley-14', 'politica-3'],
  },
]

export function privacy(body) {
  const text = field(body.formulario, 4000, 'formulario').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  const findings = rules.filter(rule => rule.pattern.test(text)).map(({ pattern, ...finding }) => finding)
  const referenceIds = new Set(findings.flatMap(item => item.fuentes))
  return {
    estado: 'revisión humana',
    hallazgos: findings,
    referencias: [...referenceIds].map(id => ({ id, ...sources[id] })),
  }
}
