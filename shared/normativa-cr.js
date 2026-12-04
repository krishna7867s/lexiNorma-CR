const initialArticles = [
  {
    id: '4179-2',
    number: '4179',
    article: '2',
    title: 'Ley de Asociaciones Cooperativas',
    topic: 'Naturaleza de las cooperativas',
    version: 'Texto de la reforma integral por Ley 6756',
    summary: 'Define la cooperativa como una asociación voluntaria con organización democrática y orientada al servicio.',
    quote: 'Las cooperativas son asociaciones voluntarias de personas y no de capitales, con plena personalidad jurídica, de duración indefinida y de responsabilidad limitada',
    source: 'https://www.pgrweb.go.cr/DOCS/NORMAS/1/VIGENTE/L/1980-1989/1980-1984/1982/8CD4/168C1E.HTML',
  },
  {
    id: '2-18',
    number: '2',
    article: '18',
    title: 'Código de Trabajo',
    topic: 'Contrato individual de trabajo',
    version: 'Edición del SCIJ con identificador 87820',
    summary: 'Describe el contrato individual de trabajo e incluye una presunción vinculada a la prestación de servicios.',
    quote: 'Se presume la existencia de este contrato entre el trabajador que presta sus servicios y la persona que los recibe.',
    source: 'https://pgrweb.go.cr/scij/Busqueda/Normativa/Normas/nrm_texto_completo.aspx?nValor1=1&nValor2=8045&nValor3=87820&param1=NRTC&strTipM=TC',
  },
  {
    id: '8968-1',
    number: '8968',
    article: '1',
    title: 'Ley de Protección de la Persona frente al Tratamiento de sus Datos Personales',
    topic: 'Objeto de la protección de datos personales',
    version: 'Edición del SCIJ con identificador DCEF7',
    summary: 'Establece el objetivo de la ley y vincula la protección de datos con la autodeterminación informativa.',
    quote: 'el respeto a sus derechos fundamentales, concretamente, su derecho a la autodeterminación informativa en relación con su vida o actividad privada',
    source: 'https://pgrweb.go.cr/DOCS/NORMAS/1/VIGENTE/L/2010-2019/2010-2014/2011/1153F/DCEF7.HTML',
  },
  {
    id: '8968-5',
    number: '8968',
    article: '5',
    title: 'Ley de Protección de la Persona frente al Tratamiento de sus Datos Personales',
    topic: 'Consentimiento informado',
    version: 'Artículo citado en el pronunciamiento PGR de referencia 22451',
    summary: 'Regula la información previa al solicitar datos personales y el consentimiento para su tratamiento, con las excepciones indicadas en la ley.',
    source: 'https://sinalevi.go.cr/ResultadosPronunciamiento/Informacion?param1=22451&param2=0',
  },
]

// Each entry inherits the consulted edition of its own law.
const additionalArticles = {
  '4179': [
    ['3', 'Derecho de voz, voto y adhesión', 'Enumera los principios cooperativos, entre ellos la afiliación libre, el retiro voluntario y un voto por asociado.'],
    ['34', 'Estatutos y derechos de los asociados', 'Enumera el contenido requerido de los estatutos, incluidas las reglas de ingreso, retiro y exclusión y los derechos y deberes de los asociados.'],
    ['36', 'Órganos de dirección y vigilancia', 'Identifica la asamblea general, el consejo de administración, la gerencia y los comités como órganos de dirección, administración y vigilancia.'],
    ['43', 'Voto y representación en asamblea', 'Reconoce un voto por asociado y establece condiciones para la representación mediante otra persona asociada.'],
    ['44', 'Cuórum en asamblea de asociados o delegados', 'Distingue el cuórum aplicable según el tipo de asamblea y la convocatoria. La edición consultada identifica la reforma de la Ley 10451.'],
    ['45', 'Convocatoria a asamblea', 'Indica quién convoca la asamblea y qué órganos o grupos de asociados pueden solicitarla.'],
    ['60', 'Ingreso y retiro voluntario de asociados', 'Admite ciertas condiciones estatutarias de admisión y de retiro y protege el derecho de retiro voluntario.'],
  ],
  '2': [
    ['19', 'Alcance de las obligaciones del contrato de trabajo', 'Vincula las obligaciones contractuales con lo pactado y con sus consecuencias según la buena fe, la equidad, los usos, la costumbre o la ley.'],
    ['26', 'Contrato laboral a plazo fijo', 'Vincula el uso del plazo fijo con la naturaleza del servicio y contempla cuándo puede tratarse como indefinido en beneficio de la persona trabajadora.'],
    ['28', 'Preaviso laboral en contratos indefinidos', 'Regula el aviso previo cuando una parte pone fin, sin justa causa, a un contrato de trabajo por tiempo indefinido.'],
  ],
}

export const normativaCR = initialArticles.flatMap(entry => {
  const { number, title, version, source } = entry
  const metadata = { number, title, version, source, checkedAt: '2026-12-04' }

  return [
    { ...entry, checkedAt: metadata.checkedAt },
    ...(additionalArticles[number] ?? []).map(([article, topic, summary]) => ({
      ...metadata, id: `${number}-${article}`, article, topic, summary,
    })),
  ]
})
