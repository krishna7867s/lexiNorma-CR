import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useOutletContext, useParams, useSearchParams } from 'react-router'
import { apiRequest } from '../authApi.js'
import ContractUpload from './ContractUpload.jsx'

const control = 'rounded-md border border-line bg-obsidiana px-3 py-2'
const mainButton = 'work-primary disabled:opacity-60'
const legalStatus = { vigente: 'vigente', derogada: 'derogada', sin_confirmar: 'vigencia sin confirmar' }
const costaRicaDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Costa_Rica', year: 'numeric', month: '2-digit', day: '2-digit',
})


export default function LegalPage() {
  const { code, fragment } = useParams()
  const [query] = useSearchParams()
  const { roles } = useOutletContext()
  const { state: navigation } = useLocation()
  const date = query.get('fecha') ?? costaRicaDate.format(new Date())
  const draft = query.get('borrador')
  const initialMode = query.get('modo')
  const base = `/panel/expedientes/${encodeURIComponent(code)}/juridico`
  const detector = roles.some(role => ['Administrador', 'Colaborador'].includes(role)) &&
    (draft || initialMode === 'contradicciones')
  const origin = navigation?.citationOrigin
  const trace = origin?.base === base && origin.fragment === fragment && origin.date === date ? origin : null
  return <section className="work-stack">
    <header className="work-hero">
      <div className="grid gap-2">
        <p className="work-kicker">{code}</p>
        <h1 className="work-title">{fragment ? 'Modo Rayos X' : detector ? 'Detector de contradicciones' : 'Consola jurídica'}</h1>
      </div>
      {fragment && <Link className="work-secondary" to={`${base}?${new URLSearchParams({ fecha: date,
        ...(draft && { borrador: draft }) })}`}>← {draft ? 'Volver al borrador' : 'Volver a la consulta'}</Link>}
    </header>
    {fragment
      ? <Citation key={JSON.stringify([code, fragment, date, draft])} code={code} fragment={fragment} date={date} base={base} trace={trace} draft={detector ? draft : null} />
      : <LegalForm key={JSON.stringify([code, date, draft, initialMode])} code={code} date={date} base={base}
        draft={draft} initialMode={initialMode} />}
  </section>
}

function LegalForm({ code, date, base, draft, initialMode }) {
  const { roles } = useOutletContext()
  const navigate = useNavigate()
  const staff = roles.some(role => ['Administrador', 'Colaborador'].includes(role))
  const mode = staff && (draft || initialMode === 'contradicciones') ? 'contradicciones' : 'consulta'
  const [state, setState] = useState({})
  const detector = mode === 'contradicciones'
  const [proposal, setProposal] = useState('')
  const [applied, setApplied] = useState(false)
  const proposalInput = useRef(null)

  useEffect(() => {
    if (!draft || !detector) return
    const controller = new AbortController()
    setState({ pending: true })
    apiRequest(`juridico/${encodeURIComponent(code)}/contradicciones/${encodeURIComponent(draft)}`,
      { signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) setState({ result }) })
      .catch(error => { if (!controller.signal.aborted) setState({ error: error.message }) })
    return () => controller.abort()
  }, [code, draft, detector])

  async function submit(event) {
    event.preventDefault()
    const body = Object.fromEntries(new FormData(event.currentTarget))
    setApplied(false)
    setState({ pending: true })
    try {
      const result = await apiRequest(`juridico/${encodeURIComponent(code)}/${mode}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      })
      setState({ result, question: body.pregunta })
    } catch (error) {
      setState({ error: error.message })
    }
  }

  const { result } = state
  return <div className="work-stack">
    <Link className="w-fit text-focus underline" to={staff ? '/panel/agentes' : `/panel/expedientes/${encodeURIComponent(code)}`}>
      ← {staff ? 'Volver al centro' : 'Volver al expediente'}
    </Link>
    <section className="work-card">
    <h2 className="work-heading mb-3">{detector ? 'Borrador y fecha de cotejo' : 'Consulta contractual'}</h2>
    {staff && <label className="grid gap-1">Herramienta
      <select className={control} value={mode} disabled={state.pending} onChange={event => {
        navigate(`${base}?${new URLSearchParams({ fecha: date, modo: event.target.value })}`)
      }}>
        <option value="consulta">Asistente jurídico</option>
        <option value="contradicciones">Detector de contradicciones</option>
      </select>
    </label>}
    <form className={detector ? 'detector-editor' : 'work-form'} onSubmit={submit}>
      {detector && <p className="detector-editor-hint text-sm text-silver">Ingresá el pasaje de la adenda que establece el plazo de preaviso, pago o entrega.</p>}
      <label className="grid gap-1" key={mode}>{detector ? 'Borrador de adenda' : 'Pregunta'}
        <textarea ref={detector ? proposalInput : undefined} className={control} rows={detector ? 6 : 3} name={detector ? 'adenda' : 'pregunta'}
          maxLength={detector ? 4000 : 2000} required
          {...(detector ? { value: proposal, onChange: event => { setProposal(event.target.value); setApplied(false) } }
            : { placeholder: 'Escribí tu pregunta sobre el expediente' })} />
      </label>
      <div className={detector ? 'detector-editor-controls' : 'contents'}><label className="grid gap-1">Fecha de referencia
        <input className={control} type="date" name="fecha" defaultValue={date} required />
      </label>
      <button className={mainButton} disabled={state.pending}>{detector ? 'Comparar pasajes' : 'Consultar contrato'}</button>
      {applied && <p role="status" className="text-sm text-silver">Sugerencia cargada en el borrador. Comparala antes de continuar.</p>}
      </div>
    </form>
    {state.error && <p className="mt-3 text-focus" role="alert">{state.error}</p>}
    </section>
    {state.pending && <ConsoleLoading />}
    {!result && !state.pending && !state.error && !detector && <ConsoleIntro />}
    {staff && !detector && <ContractUpload code={code} />}
    {result && (detector ? <DetectorResult result={result} base={base} canAudit={roles.includes('Administrador')}
      onUseSuggestion={() => {
        setProposal(result.sugerencia)
        setApplied(true)
        proposalInput.current?.focus()
      }} />
      : <ContractAnswer result={result} base={base} canAudit={roles.includes('Administrador')}
      followUp={roles.includes('Cliente') && state.question ? { code, question: state.question } : null} />)}
    {detector && <ContradictionTasks code={code} base={base} currentFolio={result?.folio} />}
    {detector && <ContradictionDrafts code={code} base={base} currentFolio={result?.folio} />}
    {result?.referencias_normativas?.length > 0 && <section className="work-card work-stack" aria-labelledby="normative-sources">
      <h2 id="normative-sources" className="work-heading">Referencias normativas</h2>
      <p className="text-silver">Verificá en cada ficha la edición consultada y la vigencia de la norma.</p>
      <ul className="work-stack">
        {result.referencias_normativas.map(reference => <li key={reference.id} className="work-inset grid gap-2">
          <p className="work-kicker">Ley {reference.number} · Artículo {reference.article}</p>
          <h3 className="font-semibold">{reference.title}</h3>
          {reference.catalogo ? <>
            <p className="text-sm text-silver">{reference.topic} · Estado en catálogo: {legalStatus[reference.status] ?? 'sin estado confirmado'} ·
              {' '}edición {reference.version ?? 'sin versión registrada'} · extracción del {reference.checkedAt}</p>
            <p className={reference.extraccion_reciente ? 'text-sm text-silver' : 'text-sm text-focus'}>{reference.extraccion_reciente
              ? 'Extracción dentro del límite configurado; confirmá cambios posteriores en SINALEVI.'
              : 'Extracción desactualizada: el estado no confirma la vigencia actual. Consultá SINALEVI.'}</p>
            <blockquote className="work-source work-citation">{reference.quote}</blockquote>
            <a className="work-secondary w-fit" href={reference.source} target="_blank" rel="noopener noreferrer">
              Ver ficha oficial de esta edición en SINALEVI
            </a>
          </> : <>
            <p>{reference.summary}</p>
            <Link className="work-secondary w-fit" to={`/panel/normativa/${encodeURIComponent(reference.id)}`}>
              Abrir artículo {reference.article} en Rayos X
            </Link>
          </>}
        </li>)}
      </ul>
    </section>}
  </div>
}

function ContractAnswer({ result, base, followUp, canAudit }) {
  const assertions = result.afirmaciones ?? []
  const trace = result.trazabilidad
  const sources = trace?.fragmentos ?? [...new Map(assertions.map(({ cita }) => [cita.id, cita])).values()]
  return <div className={trace || sources.length ? 'work-result-grid' : 'work-stack'}>
    <article className="work-card work-answer work-stack">
      <p className="work-kicker">{result.estado === 'referencia_normativa' ? 'Consulta normativa' : 'Respuesta contractual'}</p>
      <StatusBanner estado={result.estado} />
      <h2 className="work-heading" role="status">{result.mensaje}</h2>
      {assertions.length > 0 && <ul className="work-stack">
        {assertions.map((claim, index) => <li className="work-inset p-4" key={index}>
          {claim.texto !== result.mensaje && claim.texto !== claim.extracto && <p className="mb-2">{claim.texto}</p>}
          <Quote title="Pasaje de respaldo" text={claim.extracto} />
          {claim.cita.origen === 'normativa'
            ? <a className="mt-2 inline-block text-focus underline" href={claim.cita.fuente_url}
              target="_blank" rel="noopener noreferrer">
              Fuente oficial · {claim.cita.clausula} · Ley {claim.cita.numero_ley}
            </a>
            : <Link className="mt-2 inline-block text-focus underline"
              {...citationLink(base, claim.cita.id, result)}>
              Cláusula {claim.cita.clausula} · Versión {claim.cita.version}
            </Link>}
        </li>)}
      </ul>}
      {result.sin_respaldo?.length > 0 && <section aria-labelledby="unsupported-evidence">
        <h3 id="unsupported-evidence" className="font-semibold text-focus">Puntos sin respaldo documental</h3>
        <ul className="mt-2 list-disc pl-5 text-silver">
          {result.sin_respaldo.map((item, index) => <li key={index}>{item}</li>)}
        </ul>
      </section>}
      {followUp && ['evidencia_insuficiente', 'respuesta_parcial'].includes(result.estado) &&
        <section className="work-inset grid gap-2 p-4" aria-labelledby="request-review">
          <h3 id="request-review" className="font-semibold">Pedir revisión al equipo jurídico</h3>
          <p className="text-sm text-silver">Prepará un ticket con tu pregunta, la fecha y el folio de esta consulta. Podés editarlo antes de enviarlo.</p>
          <Link className="work-secondary w-fit" to="/panel/agentes/consultas" state={{ followUp: {
            ...followUp, date: result.fecha, folio: result.folio,
          } }}>Preparar consulta <span aria-hidden="true">→</span></Link>
        </section>}
      <p className="text-sm text-silver">{result.estado !== 'referencia_normativa' && `Fecha de referencia ${result.fecha} · `}Folio {result.folio}</p>
    </article>
    {(trace || sources.length > 0) && <aside className="work-card work-stack">
      <h2 className="work-heading">Modo Rayos X</h2>
      {trace && <>
        <dl className="grid gap-2 text-sm">
          <div className="flex justify-between gap-2"><dt className="text-silver">Rol</dt><dd>{trace.rol}</dd></div>
          <div className="flex justify-between gap-2"><dt className="text-silver">Fecha consultada</dt><dd>{result.fecha}</dd></div>
          <div className="flex justify-between gap-2"><dt className="text-silver">Folio de bitácora</dt>
            <dd><AuditFolio folio={result.folio} canAudit={canAudit} /></dd></div>
          {trace.hash_prompt && <div className="grid gap-1">
            <dt className="text-silver">SHA-256 del prompt (texto anonimizado)</dt>
            <dd className="break-all font-mono text-xs">{trace.hash_prompt}</dd>
          </div>}
        </dl>
        <p className="work-inset p-3 text-sm">{traceMethods[trace.metodo]}</p>
      </>}
      <ul className="grid gap-3">
        {sources.map(citation => <li key={citation.id} className="work-source grid gap-2">
          <p className="work-kicker">{citation.origen === 'normativa'
            ? `${citation.clausula} · Estado ${legalStatus[citation.estado_normativo] ?? 'sin estado confirmado'} · extracción ${citation.fecha_extraccion}`
            : `Cláusula ${citation.clausula} · Versión ${citation.version}`}</p>
          <p className="font-semibold">{citation.documento}</p>
          {trace && <p className="text-sm text-silver">{trace.citados.includes(citation.id) ? 'Citado en la respuesta' : 'Recuperado para revisión'}</p>}
          {citation.origen === 'normativa'
            ? <a className="work-secondary w-fit" href={citation.fuente_url} target="_blank" rel="noopener noreferrer">Abrir norma en SINALEVI</a>
            : <Link className="work-secondary w-fit" {...citationLink(base, citation.id, result)}>Abrir fragmento</Link>}
        </li>)}
      </ul>
      {trace?.normativa?.length > 0 && <section className="work-stack" aria-labelledby="trace-normative-sources">
        <h3 id="trace-normative-sources" className="font-semibold">Fuentes del catálogo normativo</h3>
        <ul className="grid gap-2">
          {trace.normativa.map(reference => <li key={reference.catalog_id} className="work-inset grid gap-1 p-3">
            <p>Ley {reference.number} · artículo {reference.article} · {legalStatus[reference.status] ?? 'sin estado confirmado'}</p>
            <p className="text-sm text-silver">Extracción {reference.checkedAt}</p>
            <a className="text-focus underline" href={reference.source} target="_blank" rel="noopener noreferrer">
              Abrir fuente oficial
            </a>
          </li>)}
        </ul>
      </section>}
    </aside>}
  </div>
}

const traceMethods = {
  regla_preaviso: 'Se extrajo el plazo de una cláusula autorizada para la fecha consultada mediante una regla local.',
  lectura_directa: 'Se buscó el número de cláusula dentro de los documentos autorizados para esa fecha. Si coinciden varias fuentes, se muestran para revisión.',
  biblioteca: 'Se consultó la biblioteca normativa de LexiNorma.',
  busqueda_documental: 'Se buscaron fragmentos autorizados y vigentes para esa fecha. La consulta no obtuvo fuentes para enviar al modelo.',
  modelo_con_fuentes: 'Se recuperaron fragmentos autorizados del contrato y art\u00edculos vigentes del cat\u00e1logo. Cada afirmaci\u00f3n exige una cita textual y una fuente verificable.',
  abstencion: 'No se generó una interpretación. Podés pedir una cláusula por número, por ejemplo «¿Qué dice la cláusula 4?».',
}

const findings = {
  rojo: 'Rojo · Contradicción detectada',
  verde: 'Verde · Los plazos coinciden',
  amarillo: 'Amarillo · Comparación inconclusa',
}

const draftLink = (base, draft) => `${base}?${new URLSearchParams({ fecha: draft.fecha, borrador: draft.folio })}`

const citationLink = (base, id, result) => ({
  to: `${base}/citas/${encodeURIComponent(id)}?${new URLSearchParams({ fecha: result.fecha })}`,
  state: { citationOrigin: { base, fragment: String(id), date: result.fecha, folio: result.folio,
    rol: result.trazabilidad?.rol, metodo: result.trazabilidad?.metodo,
    hash_prompt: result.trazabilidad?.hash_prompt } },
})

const statusBanners = {
  respuesta_con_cita: ['Con cita', 'La respuesta está respaldada por cláusulas vigentes para la fecha consultada.'],
  respuesta_parcial: ['Respaldo parcial', 'Parte de la respuesta tiene cita. Los puntos sin respaldo se listan abajo.'],
  evidencia_insuficiente: ['Evidencia insuficiente', 'No encontramos cláusulas que respalden una respuesta. Podés pedir revisión al equipo jurídico.'],
  referencia_normativa: ['Consulta normativa', 'La respuesta proviene de la biblioteca normativa, no de un contrato del expediente.'],
}

function StatusBanner({ estado }) {
  const [label, detail] = statusBanners[estado] ?? []
  if (!label) return null
  return <div className={`legal-status legal-status-${estado}`} role="status">
    <strong>{label}</strong>
    <span>{detail}</span>
  </div>
}

function ConsoleIntro() {
  return <section className="work-card legal-intro" aria-labelledby="console-intro-title">
    <h2 id="console-intro-title" className="work-heading">Preguntá sobre el contrato vigente</h2>
    <p className="text-silver">La respuesta muestra cada cláusula citada, su versión y su página. Si falta respaldo, lo indicamos sin inventar una interpretación.</p>
  </section>
}

function ConsoleLoading() {
  return <section className="work-card legal-loading" role="status" aria-live="polite">
    <p className="font-semibold">Consultando fuentes autorizadas…</p>
    <span className="legal-loading-bar" aria-hidden="true" />
    <span className="legal-loading-bar short" aria-hidden="true" />
  </section>
}

function ContradictionTasks({ code, base, currentFolio }) {
  const [state, setState] = useState({})
  const [revision, setRevision] = useState(0)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState({})
  const prefix = `juridico/${encodeURIComponent(code)}`

  useEffect(() => {
    const controller = new AbortController()
    apiRequest(`${prefix}/tareas-contradicciones`, { signal: controller.signal })
      .then(items => { if (!controller.signal.aborted) setState({ items }) })
      .catch(error => { if (!controller.signal.aborted) setState({ error: error.message }) })
    return () => controller.abort()
  }, [prefix, revision])

  async function update(folio, closing, body) {
    setBusy(true)
    setMessage({})
    try {
      await apiRequest(`${prefix}/contradicciones/${encodeURIComponent(folio)}/tarea${closing ? '/cerrar' : ''}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      })
      setMessage({ text: closing ? 'Tarea cerrada.' : 'Tarea asignada.' })
      setRevision(value => value + 1)
    } catch (error) {
      setMessage({ text: error.message, error: true })
    } finally {
      setBusy(false)
    }
  }

  return <section className="work-card work-stack" aria-labelledby="contradiction-tasks">
    <h2 id="contradiction-tasks" className="work-heading">Tareas del expediente</h2>
    {state.error && <p role="alert">{state.error}</p>}
    {!state.items && !state.error && <p role="status">Cargando tareas&hellip;</p>}
    {state.items?.length === 0 && <p>Todavía no hay tareas registradas.</p>}
    {currentFolio && state.items && !state.items.some(task => task.folio === currentFolio) &&
      <form className="work-form" onSubmit={event => {
        event.preventDefault()
        void update(currentFolio, false, Object.fromEntries(new FormData(event.currentTarget)))
      }}>
        <p>Asigná la revisión del hallazgo #{currentFolio} al responsable del expediente.</p>
        <label className="grid gap-1">Fecha límite
          <input className={control} type="date" name="vence" min={costaRicaDate.format(new Date())} required />
        </label>
        <button className={mainButton} disabled={busy}>Asignar revisión</button>
      </form>}
    {message.text && <p role={message.error ? 'alert' : 'status'}>{message.text}</p>}
    {state.items?.length > 0 && <ul className="work-stack">
      {state.items.map(task => <li key={task.folio} className="work-inset flex flex-wrap items-center justify-between gap-3 p-3">
        <div>
          {task.puede_abrir ? <Link className="text-focus underline" to={draftLink(base, task)}>Hallazgo #{task.folio}</Link>
            : <p>Hallazgo #{task.folio}</p>}
          <p>{task.responsable} &middot; Vence {task.vence}</p>
          <p className="text-sm text-silver">{task.cerrada ? 'Cerrada' : task.recordatorio ? 'Pendiente · Aviso de vencimiento' : 'Pendiente'}</p>
        </div>
        {!task.cerrada && task.puede_cerrar &&
          <button type="button" className={mainButton} disabled={busy} onClick={() => update(task.folio, true, {})}>Cerrar tarea</button>}
      </li>)}
    </ul>}
  </section>
}

function ContradictionDrafts({ code, base, currentFolio }) {
  const [state, setState] = useState({})
  useEffect(() => {
    const controller = new AbortController()
    apiRequest(`juridico/${encodeURIComponent(code)}/contradicciones`, { signal: controller.signal })
      .then(items => { if (!controller.signal.aborted) setState({ items }) })
      .catch(error => { if (!controller.signal.aborted) setState({ error: error.message }) })
    return () => controller.abort()
  }, [code, currentFolio])

  return <section className="work-card work-stack" aria-labelledby="saved-contradictions">
    <h2 id="saved-contradictions" className="work-heading">Borradores recientes</h2>
    {state.error && <p role="alert">{state.error}</p>}
    {state.items?.length === 0 && <p className="text-silver">Todavía no hay borradores disponibles.</p>}
    {state.items?.length > 0 && <ul className="grid gap-2">
      {state.items.map(item => <li key={item.folio} className="work-inset flex flex-wrap items-center justify-between gap-2 p-3">
        <span>{findings[item.semaforo]} · {item.fecha}</span>
        <Link className="work-secondary" to={draftLink(base, item)}>Abrir folio {item.folio}</Link>
      </li>)}
    </ul>}
  </section>
}

function AuditFolio({ folio, canAudit }) {
  return canAudit && folio
    ? <Link className="text-focus underline" to={`/panel/agentes?${new URLSearchParams({ folio })}`}>{folio}
      <span className="sr-only">, abrir en la bitácora de agentes</span></Link>
    : folio
}

function DetectorResult({ result, base, canAudit, onUseSuggestion }) {
  const { cita, pasaje_adenda: draft } = result
  const criterion = { pago: 'Plazo de pago', entrega: 'Plazo de entrega' }[result.criterio]
  return <article className="work-card work-answer work-stack detector-result" data-semaforo={result.semaforo} aria-labelledby="detector-finding">
    <header className="detector-summary">
      <div className="grid gap-2">
        {criterion && <p className="work-kicker">{criterion}</p>}
        <h2 id="detector-finding" className="work-heading" data-finding={result.semaforo} role="status">{findings[result.semaforo]}</h2>
        <p>{result.mensaje}</p>
      </div>
      {result.estado === 'pendiente_revision' &&
        <p className="detector-review">Pendiente de revisión humana</p>}
    </header>

    {(cita || result.sugerencia) && <div className="detector-analysis">
    {draft && cita && <section className="work-stack" aria-label="Cotejo contractual">
      <ComparisonPassage title="Adenda propuesta" label="Plazo propuesto" text={draft} />
      <ComparisonPassage title="Cláusula vigente" label="Plazo contractual" text={cita.texto} />
    </section>}

    {(cita || result.sugerencia) && <aside className="work-stack" aria-label="Fuente y propuesta de corrección">
    {cita && <div className="work-inset detector-source">
      <div>
        <p className="font-semibold">{cita.documento}</p>
        <p className="text-sm text-silver">Versión {cita.version} · Cláusula {cita.clausula}</p>
      </div>
      <Link className="work-secondary" to={`${base}/citas/${cita.id}?${new URLSearchParams({ fecha: result.fecha, borrador: result.folio })}`}>Abrir en Rayos X →</Link>
    </div>}
    {result.sugerencia && <div className="work-source">
      <Quote title="Redacción sugerida" text={result.sugerencia} />
      <button type="button" className="work-primary mt-3" onClick={onUseSuggestion}>Usar sugerencia en el borrador</button>
    </div>}
    </aside>}
    </div>}
    <p className="text-sm text-silver">Fecha de referencia {result.fecha} · Folio <AuditFolio folio={result.folio} canAudit={canAudit} /></p>
  </article>
}

function ComparisonPassage({ title, label, text }) {
  const parts = text.split(/(\b\d+\s+d[ií]as\b)/giu)
  return <section className="detector-passage work-inset">
    <p className="work-kicker">{label}</p>
    <h3 className="work-heading">{title}</h3>
    <blockquote>
      {parts.map((part, index) => index % 2 === 0 ? part : <mark key={index}>{part}</mark>)}
    </blockquote>
  </section>
}

function Quote({ title, text }) {
  return <section>
    <h3 className="font-semibold">{title}</h3>
    <blockquote className="mt-1 whitespace-pre-wrap border-l border-focus pl-3">{text}</blockquote>
  </section>
}

function Citation({ code, fragment, date, base, trace, draft }) {
  const { roles } = useOutletContext()
  const canAudit = roles.includes('Administrador')
  const [state, setState] = useState({})
  useEffect(() => {
    const controller = new AbortController()
    apiRequest(`juridico/${encodeURIComponent(code)}/citas/${encodeURIComponent(fragment)}?fecha=${encodeURIComponent(date)}`,
      { signal: controller.signal })
      .then(citation => { if (!controller.signal.aborted) setState({ citation }) })
      .catch(error => { if (!controller.signal.aborted) setState({ error: error.message }) })
    return () => controller.abort()
  }, [code, fragment, date])
  const [comparison, setComparison] = useState(null)
  useEffect(() => {
    if (!draft) return
    const controller = new AbortController()
    apiRequest(`juridico/${encodeURIComponent(code)}/contradicciones/${encodeURIComponent(draft)}`,
      { signal: controller.signal })
      .then(result => {
        if (controller.signal.aborted) return
        const matches = result.cita?.id === fragment && result.fecha === date
        setComparison(matches && result.pasaje_adenda ? { result } : { unavailable: true })
      })
      .catch(() => { if (!controller.signal.aborted) setComparison({ unavailable: true }) })
    return () => controller.abort()
  }, [code, date, draft, fragment])

  const { citation, error } = state
  return <div className="legal-xray">
    {error && <p className="work-card" role="alert">{error}</p>}
    {!citation && !error && <p className="work-card" role="status">Cargando cita…</p>}
    {citation && <>
      <article className="work-card legal-xray-passage" aria-labelledby="xray-passage-title">
        <p className="work-kicker">Pasaje citado</p>
        <h2 id="xray-passage-title" className="legal-xray-heading">Cláusula {citation.clausula}</h2>
        {comparison?.result ? <div className="detector-passages">
          <ComparisonPassage title="Adenda propuesta" label="Pasaje comparado" text={comparison.result.pasaje_adenda} />
          <ComparisonPassage title="Cláusula de referencia" label="Pasaje citado" text={citation.texto} />
        </div> : <blockquote className="legal-xray-quote">{citation.texto}</blockquote>}
        {draft && !comparison && <p role="status" className="text-silver">Cargando el cotejo guardado…</p>}
        {comparison?.unavailable && <p role="status" className="text-silver">El cotejo guardado no está disponible para esta cita.</p>}
        <p className="text-silver">Verificá que el pasaje corresponda a la versión y a la fecha antes de usarlo en un documento.</p>
      </article>
      <aside className="legal-xray-side" aria-label="Fuente y trazabilidad">
        <section className="work-card legal-xray-source" aria-labelledby="xray-source-title">
          <h2 id="xray-source-title" className="work-heading">Fuente</h2>
          <dl className="grid gap-2">
            <div><dt className="text-silver">Documento</dt><dd className="font-semibold">{citation.documento}</dd></div>
            <div><dt className="text-silver">Cláusula</dt><dd>{citation.clausula}</dd></div>
            <div><dt className="text-silver">Versión</dt><dd>{citation.version}</dd></div>
            {citation.pagina && <div><dt className="text-silver">Página del PDF</dt><dd>{citation.pagina}</dd></div>}
            <div><dt className="text-silver">Vigente desde</dt><dd>{citation.desde}</dd></div>
            <div><dt className="text-silver">Vigente hasta</dt><dd>{citation.hasta ?? 'Sin fecha de fin'}</dd></div>
            <div><dt className="text-silver">Fecha consultada</dt><dd>{date}</dd></div>
            {citation.hash_documento && <div className="grid gap-1">
              <dt className="text-silver">SHA-256 del archivo · versión {citation.version}</dt>
              <dd className="break-all font-mono text-xs">{citation.hash_documento}</dd>
            </div>}
          </dl>
          {citation.categoria === 'contrato' && <CurrentValidity code={code} fragment={fragment} date={date} base={base} />}
        </section>
        {comparison?.result && <section className="work-card legal-xray-trace" aria-labelledby="xray-comparison-title">
          <h2 id="xray-comparison-title" className="work-heading">Hallazgo registrado</h2>
          <p>{findings[comparison.result.semaforo]}</p>
          <p>{comparison.result.mensaje}</p>
          <p className="text-sm text-silver">Folio <AuditFolio folio={comparison.result.folio} canAudit={canAudit} /></p>
        </section>}
        {(trace?.folio || trace?.rol) && <section className="work-card legal-xray-trace" aria-labelledby="xray-trace-title">
          <h2 id="xray-trace-title" className="work-heading">Trazabilidad</h2>
          <dl className="legal-xray-trace-grid">
            {trace.rol && <div><dt className="text-silver">Rol</dt><dd>{trace.rol}</dd></div>}
            {trace.folio && <div><dt className="text-silver">Folio</dt><dd><AuditFolio folio={trace.folio} canAudit={canAudit} /></dd></div>}
          </dl>
          {traceMethods[trace.metodo] && <p className="work-inset p-3 text-sm">{traceMethods[trace.metodo]}</p>}
        </section>}
      </aside>
    </>}
  </div>
}

const validityMessages = {
  vigente: 'La versión citada abarca la fecha de hoy.',
  derogada: 'La versión citada está derogada para la fecha de hoy.',
  sustituida: 'La versión citada fue sustituida para la fecha de hoy.',
  vencida: 'La vigencia de la versión citada ya terminó.',
  futura: 'La versión citada todavía no está vigente.',
}

function CurrentValidity({ code, fragment, date, base }) {
  const [state, setState] = useState({})

  async function compare() {
    setState({ pending: true })
    try {
      const result = await apiRequest(
        `juridico/${encodeURIComponent(code)}/citas/${encodeURIComponent(fragment)}/vigencia-actual?fecha=${encodeURIComponent(date)}`,
      )
      setState({ result })
    } catch (error) {
      setState({ error: error.message })
    }
  }

  const { result } = state
  return <div className="grid gap-3">
    <button type="button" className="work-secondary" disabled={state.pending} onClick={compare}>
      {state.pending ? 'Verificando vigencia…' : 'Verificar vigencia hoy'}
    </button>
    {state.error && <p role="alert" className="text-focus">{state.error}</p>}
    {result && <div className="work-source grid gap-2" role="status">
      <p>{validityMessages[result.estado]} <time dateTime={result.fecha}>{result.fecha}</time></p>
      {result.solape && <p className="text-focus">Hay versiones solapadas. Revisá el historial antes de aplicar una cláusula.</p>}
      {result.documentoVigente && <p className="text-silver">Versión vigente {result.documentoVigente.version} · {result.documentoVigente.documento}</p>}
      {!result.documentoVigente && !result.solape && <p>No hay una versión vigente disponible para esta fecha.</p>}
      {result.documentoVigente && !result.citaVigente && <p>No hay una cláusula equivalente inequívoca en la versión vigente.</p>}
      {result.citaVigente && (result.citaVigente.id !== fragment || result.fecha !== date) &&
        <Link className="work-primary w-fit" to={`${base}/citas/${encodeURIComponent(result.citaVigente.id)}?fecha=${encodeURIComponent(result.fecha)}`}>
          Abrir cláusula vigente
        </Link>}
    </div>}
  </div>
}
