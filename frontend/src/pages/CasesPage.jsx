import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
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
      {result && (documentId ? <DocumentDetail document={result} code={code} /> : code ? (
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
      ) : <CasesList cases={result} />)}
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
        setMessage(data.length ? '' : 'Todavía no hay facturas confirmadas.')
      })
      .catch(() => {
        if (!controller.signal.aborted) setMessage('No se pudieron cargar las facturas.')
      })
    return () => controller.abort()
  }, [code])
  return <section className="work-card">
    <h2 className="work-heading">Facturas confirmadas</h2>
    {message && <p role="status" className="mt-2 text-silver">{message}</p>}
    {items?.length > 0 && <ul className="mt-3 grid gap-3">
      {items.map(invoice => <li key={invoice.id} className="rounded-md border border-line bg-obsidiana p-4">
        <p className="font-semibold">{invoice.numero} · {invoice.emisor}</p>
        <p className="mt-1 text-silver">Subtotal {invoice.subtotal} · Impuestos {invoice.impuestos} · Total {invoice.total} {invoice.moneda}</p>
      </li>)}
    </ul>}
  </section>
}

function DocumentValidity({ document }) {
  return <p className="mt-1 text-silver">Vigencia desde {document.validFrom}
    {document.validUntil ? ` hasta ${document.validUntil}` : ' · Sin fecha de fin'}
  </p>
}

function DocumentReview({ document }) {
  if (!document.reviewReason) return null
  return <p className="mt-1 text-focus">Pendiente de revisión. {document.reviewReason === 'extraccion_fallida'
    ? 'No se pudo extraer el texto del PDF.'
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

function CasesList({ cases }) {
  if (cases.length === 0) {
    return <p className="mt-4 text-silver" role="status">Todavía no tenés expedientes asignados.</p>
  }

  return (
    <section className="work-card">
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h2 className="work-heading">Expedientes asignados</h2>
      <p className="text-sm text-silver">{cases.length} {cases.length === 1 ? 'expediente' : 'expedientes'}</p>
    </div>
    <ul className="mt-4 grid gap-2">
      {cases.map(({ code, title, status }) => (
        <li key={code}>
          <Link to={`/panel/expedientes/${encodeURIComponent(code)}`}
            className="work-inset grid gap-2 p-4 hover:border-focus sm:grid-cols-[1fr_auto] sm:items-center">
            <span className="grid gap-1"><span className="work-kicker">{code}</span>
              <span className="font-semibold">{title}</span></span>
            <span className="text-silver">{status} <span aria-hidden="true" className="ml-2 text-focus">→</span></span>
          </Link>
        </li>
      ))}
    </ul>
    </section>
  )
}
