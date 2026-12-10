import { useEffect, useState } from 'react'
import { Link, useNavigate, useOutletContext, useParams } from 'react-router'
import { apiRequest } from '../authApi.js'

export default function CasesPage() {
  const { code, documentId } = useParams()
  return <CasesContent key={JSON.stringify([code, documentId])} code={code} documentId={documentId} />
}

function CasesContent({ code, documentId }) {
  const navigate = useNavigate()
  const [result, setResult] = useState(null)
  const [message, setMessage] = useState('Cargando expedientes…')

  useEffect(() => {
    const controller = new AbortController()
    const casePath = code ? `expedientes/${encodeURIComponent(code)}` : 'expedientes'
    const path = documentId ? `${casePath}/documentos/${encodeURIComponent(documentId)}` : casePath

    async function load() {
      try {
        setResult(await apiRequest(path, { signal: controller.signal }))
        setMessage('')
      } catch (error) {
        if (controller.signal.aborted) return
        if (error.status === 401) {
          navigate('/login', { replace: true })
          return
        }
        setMessage(error.status === 403 || error.status === 404
          ? `Acceso restringido. El ${documentId ? 'documento' : 'expediente'} solicitado no está disponible para tu cuenta.`
          : 'No se pudo cargar la información. Recargá la página para reintentar.')
      }
    }

    load()
    return () => controller.abort()
  }, [code, documentId, navigate])

  if (!code) return <ClientPortal cases={result} message={message} />

  return (
    <section className="work-stack" aria-labelledby="cases-title">
      {code && <Link className="w-fit text-focus underline"
        to={documentId ? `/panel/expedientes/${encodeURIComponent(code)}` : '/panel'}>
        ← {documentId ? 'Volver al expediente' : 'Mis expedientes'}
      </Link>}
      <header className="work-hero">
        <div className="grid gap-2">
          <p className="work-kicker">{code ?? 'Portal del cliente'}</p>
          <h1 id="cases-title" className="work-title">{result?.title ?? (code ? 'Detalle del expediente' : 'Mis expedientes')}</h1>
          {result?.description && <p className="text-silver">{result.description}</p>}
          {result?.status && <p className="text-silver">Estado · {result.status}</p>}
        </div>
        {code && !documentId && result &&
          <Link className="work-primary" to={`/panel/expedientes/${encodeURIComponent(code)}/juridico`}>
            Consultar contrato <span aria-hidden="true">→</span>
          </Link>}
      </header>
      {message && <p className="work-card text-silver" role="status">{message}</p>}
      {result && (documentId ? <DocumentDetail document={result} code={code} /> : (
        <div className="work-split">
          <section className="work-card">
            <h2 className="work-heading">Documentos del expediente</h2>
            {result.documents.length === 0 ? <p className="mt-2 text-silver">No hay documentos disponibles.</p> : (
              <ul className="mt-3 grid gap-2">
                {result.documents.map(document => (
                  <li key={document.id}>
                    <Link className="work-inset block p-3 hover:border-focus"
                      to={`/panel/expedientes/${encodeURIComponent(code)}/documentos/${document.id}`}>
                      <span className="font-semibold">{document.title}</span>
                      <span className="ml-2 text-sm text-focus">Versión {document.version}</span>
                      <DocumentValidity document={document} />
                      <DocumentReview document={document} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <CaseInvoices code={code} />
        </div>
      ))}
    </section>
  )
}

function CaseInvoices({ code }) {
  const [items, setItems] = useState(null)
  const [message, setMessage] = useState('Cargando facturas…')
  useEffect(() => {
    const controller = new AbortController()
    apiRequest(`agentes/facturas/${encodeURIComponent(code)}`, { signal: controller.signal })
      .then(data => {
        if (controller.signal.aborted) return
        setItems(data)
        setMessage(data.length ? '' : 'Todavía no hay facturas publicadas.')
      })
      .catch(() => {
        if (!controller.signal.aborted) setMessage('No se pudieron cargar las facturas.')
      })
    return () => controller.abort()
  }, [code])
  return <section className="work-card">
    <h2 className="work-heading">Facturas del expediente</h2>
    {message && <p role="status" className="mt-2 text-silver">{message}</p>}
    {items?.length > 0 && <ul className="mt-3 grid gap-3">
      {items.map(invoice => <li key={invoice.id} className="rounded-md border border-line bg-obsidiana p-4">
        <p className="font-semibold">{invoice.numero} · {invoice.emisor}</p>
        <p className="mt-1 text-sm text-silver">{invoice.estado === 'anulada' ? 'Anulada' : 'Confirmada'}</p>
        <p className="mt-1 text-silver">Subtotal {invoice.subtotal} · Impuestos {invoice.impuestos} · Total {invoice.total} {invoice.moneda}</p>
      </li>)}
    </ul>}
  </section>
}

function DocumentValidity({ document }) {
  if (document.status === 'retirada') return <p className="mt-1 text-silver">Versión retirada de las consultas.</p>
  const label = { sustituida: 'Versión sustituida. ', derogada: 'Versión derogada. ' }[document.status]
  return <p className="mt-1 text-silver">Vigencia desde {document.validFrom}
    {document.validUntil ? ` hasta ${document.validUntil}` : ' · Sin fecha de fin'}
    {label && ` · ${label.trim()}`}
  </p>
}

function DocumentReview({ document }) {
  if (!document.reviewReason || document.status === 'retirada') return null
  return <p className="mt-1 text-focus">Pendiente de revisión. {document.reviewReason === 'extraccion_fallida'
    ? 'No se pudo extraer el texto del archivo.'
    : 'No se identificó una cláusula 4 inequívoca.'}</p>
}

function DocumentDetail({ document, code }) {
  return (
    <div className="work-card">
      <h2 className="work-heading">Versión {document.version}</h2>
      <DocumentValidity document={document} />
      <DocumentReview document={document} />
      {document.sections.map(section => (
        <section key={section.id} className="mt-5">
          <h3 className="font-semibold">Sección {section.number}{section.page ? ` · Página ${section.page} del PDF` : ''}</h3>
          <p className="mt-1 whitespace-pre-wrap">{section.text}</p>
        </section>
      ))}
      {document.history?.length > 0 && <section className="mt-6 border-t border-line pt-5" aria-labelledby="history-title">
        <h2 id="history-title" className="work-heading">Historial de versiones</h2>
        <ul className="mt-3 grid gap-2">
          {document.history.map(version => (
            <li key={version.id} className="work-inset flex flex-wrap items-center justify-between gap-3 p-3">
              <div>
                <p className="font-semibold">Versión {version.version}</p>
                <DocumentValidity document={version} />
                <DocumentReview document={version} />
              </div>
              {version.clauseId && <Link className="work-secondary"
                to={`/panel/expedientes/${encodeURIComponent(code)}/juridico/citas/${version.clauseId}?fecha=${encodeURIComponent(version.validFrom)}`}
                aria-label={`Abrir cláusula 4 de la versión ${version.version} en Rayos X`}>
                Abrir cláusula 4 <span aria-hidden="true">→</span>
              </Link>}
            </li>
          ))}
        </ul>
      </section>}
    </div>
  )
}

function ClientPortal({ cases, message }) {
  const { name } = useOutletContext()
  const counts = cases && [
    ['Expedientes', cases.length],
    ['En trámite', cases.filter(item => /^(en tr[aá]mite|en revisi[oó]n)$/i.test(item.status)).length],
    ['Cerrados', cases.filter(item => /^cerrado$/i.test(item.status)).length],
  ]
  const [status, setStatus] = useState('')
  const [selection, setSelection] = useState('')
  const featured = cases?.find(item => item.code === selection) ?? cases?.[0]
  const available = [...new Set(cases?.map(item => item.status).filter(Boolean))]
  const visible = status ? cases?.filter(item => item.status === status) : cases

  return <section className="work-stack client-portal" aria-labelledby="portal-title">
    <header className="work-hero client-portal-hero" style={{ '--i': 0 }}>
      <div>
        <p className="work-kicker">Portal del cliente</p>
        <h1 id="portal-title" className="work-title">{name ? `Portal de ${name}` : 'Portal del cliente'}</h1>
        <p className="client-portal-intro">Consultá el estado de tus expedientes, revisá sus documentos y seguí tus consultas.</p>
      </div>
      <Link className="work-primary" to="/panel/agentes/consultas">Registrar consulta <span aria-hidden="true">→</span></Link>
    </header>

    {message && <p className="work-card text-silver" role="status">{message}</p>}
    {counts && <dl className="client-portal-metrics" aria-label="Resumen de expedientes" style={{ '--i': 1 }}>
      {counts.map(([label, count], index) => <div className="work-card client-portal-metric" key={label}>
        <dt>{label}<span className="client-portal-metric-icon" aria-hidden="true">{['▤', '◷', '✓'][index]}</span></dt>
        <dd><CountUp value={count} /></dd>
      </div>)}
    </dl>}

    <div className="client-portal-columns" style={{ '--i': 2 }}>
      {featured && <ClientCaseOverview key={featured.code} featured={featured} cases={cases} setSelection={setSelection} />}
      <section className="work-card client-portal-cases" aria-labelledby="assigned-cases">
        <header className="client-portal-list-header">
          <h2 id="assigned-cases" className="work-heading">Expedientes asignados</h2>
          {available.length > 1 && <div className="client-portal-filter">
            <label htmlFor="portal-case-status">Estado</label>
            <select id="portal-case-status" value={status} onChange={event => setStatus(event.target.value)}>
              <option value="">Todos</option>
              {available.map(value => <option key={value}>{value}</option>)}
            </select>
          </div>}
        </header>
        {visible?.length === 0 && <p role="status" className="text-silver">Todavía no tenés expedientes asignados.</p>}
        {visible?.length > 0 && <div className="client-portal-table-scroll"><table className="client-portal-table">
          <thead><tr><th scope="col">Expediente</th><th scope="col">Asunto</th><th scope="col">Estado</th></tr></thead>
          <tbody>
          {visible.map(({ code, title, status }) => <tr key={code}>
            <th scope="row" className="work-kicker">{code}</th>
            <td><Link to={`/panel/expedientes/${encodeURIComponent(code)}`}>{title} <span aria-hidden="true">→</span></Link></td>
            <td><span className="client-portal-state">{status}</span></td>
          </tr>)}
          </tbody>
        </table></div>}
      </section>
      <aside className="work-card client-portal-links" aria-labelledby="portal-tools">
        <h2 id="portal-tools" className="work-heading">Recursos del portal</h2>
        <Link className="work-inset" to="/panel/agentes/consultas">
          <span><strong>Mis consultas</strong><small>Registrá una consulta o revisá sus respuestas.</small></span>
          <span aria-hidden="true">→</span>
        </Link>
        <Link className="work-inset" to="/panel/normativa">
          <span><strong>Normativa costarricense</strong><small>Buscá artículos y consultá las fuentes oficiales.</small></span>
          <span aria-hidden="true">→</span>
        </Link>
      </aside>
    </div>
  </section>
}

function CountUp({ value }) {
  const [shown, setShown] = useState(value)

  useEffect(() => {
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (reduceMotion || value === 0) {
      setShown(value)
      return
    }
    let frame
    const start = performance.now()
    const duration = 700
    setShown(0)
    const tick = now => {
      const progress = Math.min(1, (now - start) / duration)
      setShown(Math.round(value * (1 - Math.pow(1 - progress, 3))))
      if (progress < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [value])

  return shown
}

function ClientCaseOverview({ featured, cases, setSelection }) {
  const [record, setRecord] = useState(null)
  const [failed, setFailed] = useState(false)
  const path = `/panel/expedientes/${encodeURIComponent(featured.code)}`
  useEffect(() => {
    const controller = new AbortController()
    apiRequest(`expedientes/${encodeURIComponent(featured.code)}`, { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setRecord(data) })
      .catch(() => { if (!controller.signal.aborted) setFailed(true) })
    return () => controller.abort()
  }, [featured.code])

  return <>
    <section className="work-card client-portal-feature" aria-labelledby="portal-feature-title">
      {cases.length > 1 && <label className="client-portal-filter">Expediente en vista
        <select value={featured.code} onChange={event => setSelection(event.target.value)}>
          {cases.map(item => <option key={item.code} value={item.code}>{item.code} · {item.title}</option>)}
        </select>
      </label>}
      <header>
        <div><p className="work-kicker">{featured.code}</p><h2 className="work-heading" id="portal-feature-title">{featured.title}</h2></div>
        <span className="client-portal-state">{featured.status}</span>
      </header>
      {record?.description && <p className="text-silver">{record.description}</p>}
      <div className="client-portal-feature-actions">
        <Link to={path} className="work-primary">Abrir expediente <span aria-hidden="true">→</span></Link>
        <Link to={`${path}/juridico`} className="work-secondary">Consulta jurídica</Link>
      </div>
    </section>
    <section className="work-card client-portal-library" aria-labelledby="portal-library-title">
      <h2 className="work-heading" id="portal-library-title">Documentos del expediente</h2>
      {!record && <p className="text-silver" role="status">{failed ? 'No se pudieron cargar los documentos.' : 'Cargando documentos…'}</p>}
      {record?.documents.length === 0 && <p className="text-silver">Este expediente todavía no tiene documentos disponibles.</p>}
      {record?.documents.length > 0 && <ul>
        {record.documents.map(doc => <li key={doc.id}>
          <Link to={`${path}/documentos/${encodeURIComponent(doc.id)}`}>
            <span className="client-portal-doc-icon" aria-hidden="true">▤</span>
            <span><strong>{doc.title}</strong><small>Versión {doc.version}</small></span>
            <span aria-hidden="true">→</span>
          </Link>
        </li>)}
      </ul>}
    </section>
  </>
}
