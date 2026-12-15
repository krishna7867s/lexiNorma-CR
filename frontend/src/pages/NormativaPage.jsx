import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { apiRequest } from '../authApi.js'
import { normativaCR } from '../../../shared/normativa-cr.js'

const base = '/panel/normativa'

export default function NormativaPage() {
  const { reference } = useParams()
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  const law = params.get('ley') ?? ''
  const filters = new URLSearchParams()
  if (query) filters.set('q', query)
  if (law) filters.set('ley', law)
  const suffix = filters.size ? `?${filters}` : ''

  function update(name, value) {
    if (value) filters.set(name, value)
    else filters.delete(name)
    setParams(filters, { replace: true })
  }

  return reference
    ? <NormativaCitation entry={normativaCR.find(item => item.id === reference)} suffix={suffix} />
    : <NormativaCatalog query={query} law={law} update={update} suffix={suffix} />
}

function NormativaCatalog({ query, law, update, suffix }) {
  const [state, setState] = useState({})
  const [catalogStatus, setCatalogStatus] = useState({ loading: true })
  const [consultation, setConsultation] = useState({})
  const [question, setQuestion] = useState('')
  const search = query.trim()
  const number = law.trim()
  const hasCriteria = Boolean(search || number)

  useEffect(() => {
    const controller = new AbortController()
    apiRequest('normativa/estado', { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setCatalogStatus({ data }) })
      .catch(error => { if (!controller.signal.aborted) setCatalogStatus({ error: error.message }) })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    if (!hasCriteria) return
    const controller = new AbortController()
    const params = new URLSearchParams()
    if (search) params.set('q', search)
    if (number) params.set('ley', number)
    apiRequest(`normativa/buscar?${params}`, { signal: controller.signal })
      .then(rows => { if (!controller.signal.aborted) setState({ key: params.toString(), rows }) })
      .catch(error => { if (!controller.signal.aborted) setState({ key: params.toString(), error: error.message }) })
    return () => controller.abort()
  }, [search, number, hasCriteria])

  const currentKey = new URLSearchParams([...(search ? [['q', search]] : []), ...(number ? [['ley', number]] : [])]).toString()
  const current = state.key === currentKey ? state : {}
  const rows = current.rows ?? []

  async function ask(event) {
    event.preventDefault()
    const questionText = new FormData(event.currentTarget).get('pregunta')
    setQuestion(questionText)
    setConsultation({ pending: true })
    try {
      const result = await apiRequest('normativa/consulta', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pregunta: questionText }),
      })
      setConsultation({ result })
    } catch (error) { setConsultation({ error: error.message }) }
  }

  return <section className="work-stack" aria-labelledby="normativa-title">
    <header className="work-hero">
      <div>
        <h1 id="normativa-title" className="work-title">Normativa costarricense</h1>
        <p className="mt-2 text-silver">Catálogo de leyes y artículos de SINALEVI (Procuraduría General de la República). La fecha indica cuándo se extrajo la ficha del catálogo.</p>
      </div>
      <a className="work-secondary" href="https://sinalevi.go.cr/" target="_blank" rel="noreferrer">
        Abrir SINALEVI
      </a>
    </header>
    <section className="work-card work-stack" aria-labelledby="catalog-status-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><p className="work-kicker">Estado de la fuente</p><h2 id="catalog-status-title" className="work-heading">Catálogo SINALEVI</h2></div>
        {catalogStatus.data && <span className="work-badge">{catalogStatus.data.estado === 'reciente' ? 'Extracción reciente'
          : catalogStatus.data.estado === 'desactualizado' ? 'Requiere actualización' : 'Sin catálogo'}</span>}
      </div>
      {catalogStatus.loading && <p role="status" className="text-silver">Consultando fecha y cobertura del catálogo…</p>}
      {catalogStatus.error && <p role="alert" className="text-focus">No se pudo leer el estado: {catalogStatus.error}</p>}
      {catalogStatus.data && <>
        <p className="text-silver">{catalogStatus.data.mensaje}</p>
        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div><dt className="text-sm text-silver">Normas</dt><dd>{catalogStatus.data.catalogo.normas.toLocaleString('es-CR')}</dd></div>
          <div><dt className="text-sm text-silver">Artículos</dt><dd>{catalogStatus.data.catalogo.articulos.toLocaleString('es-CR')}</dd></div>
          <div><dt className="text-sm text-silver">Vigentes en la extracción</dt><dd>{catalogStatus.data.catalogo.vigentes.toLocaleString('es-CR')}</dd></div>
          <div><dt className="text-sm text-silver">Extraído hasta</dt><dd>{catalogStatus.data.catalogo.extraccion_hasta ?? 'Sin datos'}</dd></div>
        </dl>
        {catalogStatus.data.ultima_importacion && <p className="text-sm text-silver">Último archivo: {catalogStatus.data.ultima_importacion.nombre_archivo} · importado {new Date(catalogStatus.data.ultima_importacion.importada_en).toLocaleString('es-CR')}</p>}
      </>}
    </section>
    <section className="work-card work-stack" aria-labelledby="normative-assistant-title">
      <div><p className="work-kicker">RAG de normativa · sin expediente</p>
        <h2 id="normative-assistant-title" className="work-heading">Consultá una pregunta jurídica general</h2>
        <p className="text-silver">La respuesta se genera solo con artículos recuperados del catálogo de SINALEVI. Cada afirmación debe enlazarse a un extracto verificable.</p></div>
      <form className="work-form" onSubmit={ask} aria-busy={consultation.pending}>
        <label className="grid gap-2" htmlFor="normative-question">Pregunta
          <textarea id="normative-question" className="rounded-md border border-line bg-obsidiana px-3 py-2" name="pregunta" rows={3} maxLength={2000} required
            placeholder="Ejemplo: ¿Qué indica la Ley 8968 sobre el consentimiento informado?" />
        </label>
        <button className="work-primary w-fit" type="submit" disabled={consultation.pending}>{consultation.pending ? 'Buscando fuentes…' : 'Consultar normativa'}</button>
      </form>
      {consultation.pending && <p role="status" className="text-silver">Buscando artículos en el catálogo y comprobando la fecha de extracción…</p>}
      {consultation.error && <p role="alert" className="text-focus">{consultation.error}</p>}
      {consultation.result && <NormativeAnswer result={consultation.result} question={question} />}
    </section>
    <div className="work-card grid gap-3 md:grid-cols-2">
      <label className="grid gap-2">
        Buscar por tema, palabra o artículo
        <input className="rounded-md border border-line bg-obsidiana px-3 py-2" type="search" maxLength={200}
          value={query} onChange={event => update('q', event.target.value)} placeholder="Ejemplo: preaviso laboral" />
      </label>
      <label className="grid gap-2">
        Número de ley
        <input className="rounded-md border border-line bg-obsidiana px-3 py-2" type="text" inputMode="numeric"
          maxLength={9} pattern="[1-9][0-9]{0,8}" value={law} onChange={event => update('ley', event.target.value.replace(/\D/g, ''))}
          placeholder="Ejemplo: 8968" />
      </label>
      {!hasCriteria && <p className="text-sm text-silver md:col-span-2">Escribí un tema o un número de ley para buscar.</p>}
      {hasCriteria && !current.rows && !current.error && <p role="status" className="text-sm text-silver md:col-span-2">Buscando…</p>}
      {current.error && <p role="alert" className="text-sm text-focus md:col-span-2">{current.error}</p>}
      {current.rows && <p role="status" className="text-sm text-silver md:col-span-2">{rows.length
        ? `${rows.length} ${rows.length === 1 ? 'coincidencia' : 'coincidencias'}${rows.length === 50 ? ' (se muestran las 50 primeras)' : ''}`
        : 'No encontramos coincidencias en el catálogo. Buscá la norma en SINALEVI.'}</p>}
    </div>
    {rows.length > 0 && <ul className="grid gap-3">
      {rows.map(row => <li key={`${row.id}-${row.orden}`} className="work-card work-stack">
        <div>
          <p className="work-kicker">{row.identificador} · {row.etiqueta} · {row.estado === 'vigente' ? 'Vigente' : row.estado === 'derogada' ? 'Derogada' : 'Vigencia sin confirmar'}</p>
          <h2 className="work-heading mt-1">{row.titulo}</h2>
          <p className="mt-2 break-words">{highlight(row.fragmento)}</p>
        </div>
        <p className="text-sm text-silver">Ficha extraída el <time dateTime={row.fecha_extraccion}>{row.fecha_extraccion}</time>. {row.extraccion_reciente
          ? 'La extracción está dentro del límite de antigüedad configurado; verificá cambios posteriores en la fuente oficial.'
          : 'La extracción excede el límite configurado; este estado no confirma la vigencia actual. Consultá la fuente oficial.'}</p>
        <a className="work-primary w-fit" href={row.fuente_url} target="_blank" rel="noopener noreferrer">Ver norma en SINALEVI</a>
      </li>)}
    </ul>}
  </section>
}

function NormativeAnswer({ result, question }) {
  return <section className="work-inset work-stack p-4" aria-labelledby="normative-answer-title">
    <p className="work-kicker">{result.estado === 'respuesta_con_cita' || result.estado === 'respuesta_parcial' ? 'Respuesta con citas'
      : result.estado === 'catalogo_desactualizado' ? 'Consulta detenida por antigüedad de fuentes' : 'Fuentes y estado de la consulta'}</p>
    <h3 id="normative-answer-title" className="font-semibold">Consulta: {question}</h3>
    <p role="status" className="text-silver">{result.mensaje}</p>
    {result.afirmaciones?.length > 0 && <ol className="work-stack">
      {result.afirmaciones.map((claim, index) => <li className="work-card work-stack" key={`${claim.cita.id}-${index}`}>
        <p>{claim.texto}</p>
        <blockquote className="work-source work-citation">{claim.extracto}</blockquote>
        <p className="text-sm text-silver">{claim.cita.documento} · {claim.cita.clausula} · Estado {claim.cita.estado_normativo} al {claim.cita.fecha_extraccion}</p>
        <a className="work-secondary w-fit" href={claim.cita.fuente_url} target="_blank" rel="noopener noreferrer">Comprobar en SINALEVI</a>
      </li>)}
    </ol>}
    {result.sin_respaldo?.length > 0 && <p className="text-sm text-silver">Parte sin respaldo: {result.sin_respaldo.join(' · ')}</p>}
    {result.fuentes?.length > 0 && <div className="work-stack">
      <h4 className="font-semibold">Fragmentos recuperados</h4>
      {result.fuentes.map(source => <article className="work-card work-stack" key={source.id}>
        <p className="work-kicker">{source.documento} · {source.clausula}</p>
        <p className="text-sm text-silver">Estado {source.estado_normativo} en la extracción del {source.fecha_extraccion}. Esa fecha no confirma cambios posteriores.</p>
        <blockquote className="work-source work-citation">{source.extracto}</blockquote>
        <a className="work-secondary w-fit" href={source.fuente_url} target="_blank" rel="noopener noreferrer">Ver ficha oficial en SINALEVI</a>
      </article>)}
    </div>}
    {result.trazabilidad && <details className="text-sm text-silver">
      <summary className="cursor-pointer font-semibold">Trazabilidad · folio {result.folio}</summary>
      <p className="mt-2">Rol: {result.trazabilidad.rol} · Método: {result.trazabilidad.metodo} · Fecha: {result.trazabilidad.fecha_consulta}</p>
      <p>Fragmentos recuperados: {result.trazabilidad.fragmentos.length} · Proveedor: {result.modelo_ia ?? 'No utilizado'}</p>
    </details>}
  </section>
}

// ts_headline marca las coincidencias con <b>…</b>. Se renderiza como texto y no como HTML.
function highlight(fragment = '') {
  return fragment.split(/<\/?b>/).map((part, index) => index % 2
    ? <mark key={index} className="bg-transparent font-semibold text-focus">{part}</mark>
    : <span key={index}>{part}</span>)
}

function NormativaCitation({ entry, suffix }) {
  return <section className="work-stack">
    <header className="work-hero">
      <h1 className="work-title">Modo Rayos X</h1>
      <Link className="work-secondary" to={`${base}${suffix}`}>Volver a normativa</Link>
    </header>
    {entry ? <article className="work-card work-stack">
      <div>
        <p className="work-kicker">Ley {entry.number} · Artículo {entry.article}</p>
        <h2 className="work-heading mt-1">{entry.title}</h2>
      </div>
      <section>
        <h3 className="font-semibold">Resumen editorial</h3>
        <p className="mt-1">{entry.summary}</p>
      </section>
      {entry.quote && <section className="work-source work-citation">
        <h3 className="font-semibold">Fragmento del artículo</h3>
        <blockquote className="mt-2">«{entry.quote}»</blockquote>
      </section>}
      <p className="text-silver">{entry.version}. Fuente consultada el <time dateTime={entry.checkedAt}>{entry.checkedAt}</time>. Consultá la ficha oficial para comprobar la vigencia aplicable.</p>
      <a className="work-primary w-fit" href={entry.source} target="_blank" rel="noopener noreferrer">
        Ver texto en SINALEVI
      </a>
      <Link className="work-secondary w-fit" to={`${base}?${new URLSearchParams({ ley: entry.number })}`}>
        Ver otros artículos de esta norma
      </Link>
    </article> : <p className="work-card" role="status">La referencia no está en la selección de artículos.</p>}
  </section>
}
