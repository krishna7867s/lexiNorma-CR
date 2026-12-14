import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useOutletContext, useParams } from 'react-router'
import { apiRequest } from '../authApi.js'
import CurrencySummary from './CurrencySummary.jsx'
import ReportResult, { reportIndicators } from './ReportResult.jsx'
import PrivacyFindings from './PrivacyFindings.jsx'
import './agents.css'

const agentGroups = [
  { title: 'Consultas y análisis jurídico', tools: {
    juridico: ['§', 'Consultá contratos por fecha y abrí sus fuentes en Rayos X.', 'Consultar contrato'],
    contradicciones: ['≠', 'Compará una adenda con el contrato vigente y revisá las diferencias.', 'Comparar adenda'],
    consultas: ['↳', 'Registrá consultas y seguí su atención en el expediente.', 'Abrir consultas'],
  } },
  { title: 'Facturación y reportes', tools: {
    facturas: ['▤', 'Importá comprobantes y revisá los campos extraídos antes de confirmar.', 'Revisar facturas'],
    conversion: ['₡', 'Consultá el tipo de cambio y los totales por expediente y moneda.', 'Consultar tipos de cambio'],
    reportes: ['▥', 'Revisá indicadores de facturación y atención por período.', 'Generar reporte'],
  } },
  { title: 'Privacidad y comunicaciones', tools: {
    privacidad: ['◎', 'Revisá los datos de un formulario con criterios de la Ley 8968.', 'Revisar formulario'],
    comunicados: ['✉', 'Prepará un borrador institucional para revisión y aprobación.', 'Preparar comunicado'],
  } },
]

const agentGuide = {
  juridico: ['Asistente jurídico', 'IA con fuentes', 'Cliente, Colaborador y Administrador'],
  contradicciones: ['Detector de contradicciones', 'Comparación documentada', 'Colaborador y Administrador'],
  consultas: ['Triaje de consultas', 'IA para borradores', 'Cliente, Colaborador y Administrador'],
  facturas: ['Lector de facturas', 'Extracción y validación tributaria', 'Colaborador y Administrador'],
  conversion: ['Contable multimoneda', 'Datos y cálculos verificables', 'Colaborador, Auditor y Administrador'],
  reportes: ['Analista de reportes', 'Indicadores con resumen de IA', 'Auditor y Administrador'],
  privacidad: ['Asistente de privacidad', 'Evaluación por criterios', 'Colaborador, Auditor y Administrador'],
  comunicados: ['Generador de comunicados', 'Borrador con IA y revisión humana', 'Colaborador y Administrador'],
}

const control = 'w-full rounded-md border border-line bg-obsidiana px-3 py-2'
const action = 'min-h-11 rounded-md bg-burgundy px-4 py-2 font-semibold text-on-accent hover:bg-burgundy-hover disabled:opacity-60'
const invoiceMedia = { xml: 'application/xml', pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png' }
const titles = {
  id: 'Folio', numero: 'Número', estado: 'Estado', validacion: 'Validación tributaria',
  fuente_validacion: 'Fuente de validación',
  total_crc: 'Total en colones', fecha_tasa: 'Fecha de la tasa', fuente_tasa: 'Fuente de la tasa',
  usd: 'Dólares', crc: 'Colones', fecha_solicitada: 'Fecha solicitada',
  respuesta_enviada: 'Respuesta enviada', respuesta_sugerida_ia: 'Borrador interno',
  total_confirmado_crc: 'Total confirmado en colones', facturas_confirmadas: 'Facturas confirmadas',
  tickets_recibidos: 'Tickets recibidos', tickets_respondidos: 'Tickets respondidos',
  categoria: 'Categoría', operacion: 'Operación', motivo_anulacion: 'Motivo de anulación',
  analisis_ia: 'Análisis IA', nota_ia: 'Nota IA', resumen_ejecutivo: 'Resumen ejecutivo', modelo_ia: 'Modelo IA',
}
const statuses = {
  pendiente_revision: 'Pendiente de revisión', nuevo: 'Nuevo', en_atencion: 'En atención', cerrado: 'Cerrado',
  encontrado: 'Encontrado', no_encontrado: 'Sin resultado', error_proveedor: 'Proveedor no disponible',
  borrador: 'Borrador', confirmada: 'Confirmada', anulada: 'Anulada', respondido: 'Respondido', aprobado: 'Aprobado', descartado: 'Descartado',
}
const referenceDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Costa_Rica', year: 'numeric', month: '2-digit', day: '2-digit',
})
const forms = {
  facturas: [
    ['emisor', 'Emisor'],
    ['identificacion', 'Identificación'],
    ['numero', 'Número de factura'],
    ['fecha', 'Fecha de emisión', '', 'date'],
    ['moneda', 'Moneda', '', ['USD', 'CRC']],
    ['subtotal', 'Subtotal'],
    ['impuestos', 'Impuestos'],
    ['total', 'Total'],
  ],
  conversion: [
    ['monto', 'Monto en dólares', ''],
    ['operacion', 'Operación', 'venta', ['venta', 'compra']],
    ['fecha', 'Fecha de referencia', '', 'date'],
  ],
  consultas: [
    ['asunto', 'Asunto', '', 'text', 160],
    ['mensaje', 'Mensaje', '', 'textarea', 3000],
  ],
  reportes: [['desde', 'Desde', '', 'date'], ['hasta', 'Hasta', '', 'date']],
  privacidad: [['formulario', 'Campos del formulario y finalidad', '', 'textarea', 4000]],
  comunicados: [
    ['tema', 'Tema', '', 'text', 160],
    ['audiencia', 'Audiencia', '', 'text', 120],
    ['contexto', 'Contexto institucional sin datos personales', '', 'textarea', 1200],
  ],
}
const labels = {
  facturas: 'Guardar factura para revisión', conversion: 'Calcular conversión', consultas: 'Registrar consulta',
  reportes: 'Generar reporte', privacidad: 'Revisar formulario', comunicados: 'Crear borrador',
}
const post = (path, body) => apiRequest(`agentes/${path}`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
})

function useRead(path, revision = 0) {
  const [state, setState] = useState({})
  useEffect(() => {
    if (path === null) return
    const controller = new AbortController()
    apiRequest(`agentes/${path}`, { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setState({ path, data }) })
      .catch(error => { if (!controller.signal.aborted) setState({ path, error: error.message }) })
    return () => controller.abort()
  }, [path, revision])
  return state.path === path ? state : {}
}

export default function AgentsPage() {
  const { agentId } = useParams()
  const location = useLocation()
  const auditFolio = new URLSearchParams(location.search).get('folio')
  const { roles } = useOutletContext()
  const isStaff = roles.some(role => ['Administrador', 'Colaborador'].includes(role))
  const isClient = roles.includes('Cliente') && !isStaff
  const canConsult = isStaff || isClient
  const { data: agents, error } = useRead('')
  const { data: legalCases, error: legalCasesError } = useRead(!agentId && canConsult ? 'expedientes' : null)
  const [legalCase, setLegalCase] = useState('')
  const selectedLegalCase = legalCases?.find(item => item.code === legalCase)?.code ?? legalCases?.[0]?.code
  const legalPath = selectedLegalCase && `/panel/expedientes/${encodeURIComponent(selectedLegalCase)}/juridico`
  const agent = agents?.find(item => item.id === agentId)
  const available = agents && [
    ...(legalPath ? [{ id: 'juridico', name: 'Asistente jurídico', to: legalPath }] : []),
    ...(legalPath && isStaff ? [{ id: 'contradicciones', name: 'Detector de contradicciones', to: `${legalPath}?modo=contradicciones` }] : []),
    ...agents.map(item => ({ ...item, to: item.id })),
  ]
  return (
    <section className="agent-center">
      <header className="agent-hero">
        <div>
          {agentId && <Link className="agent-back" to="/panel/agentes">← Centro de agentes</Link>}
          <h1>{agent?.name ?? 'Centro de agentes'}</h1>
          {!agentId && <p>{isClient ? 'Consultá documentos de tu expediente o enviá una consulta al equipo.'
            : 'Explorá las herramientas disponibles para tu rol activo.'}</p>}
        </div>
        {!agentId && available && <p className="agent-count"><strong>{available.length}</strong>
          <span>{available.length === 1 ? 'Herramienta disponible' : 'Herramientas disponibles'}</span></p>}
      </header>
      {error && <p role="alert" className="mt-3">{error}</p>}
      {!agents && !error && <p role="status" className="mt-3">Cargando herramientas…</p>}
      {agents && !agentId && <>
        {canConsult && selectedLegalCase && (
          <label className="agent-context">
            Expediente para las herramientas jurídicas
            <select className={control} value={selectedLegalCase} onChange={event => setLegalCase(event.target.value)}>
              {legalCases.map(item => <option key={item.code} value={item.code}>{item.code} — {item.title}</option>)}
            </select>
          </label>
        )}
        {canConsult && !legalPath && <p className="mt-5 text-sm text-silver" role={legalCasesError ? 'alert' : 'status'}>
          {legalCasesError || (legalCases ? 'No hay expedientes disponibles para las herramientas jurídicas.' : 'Cargando expedientes…')}
        </p>}
        {agentGroups.map(({ title, tools }) => {
          const entries = Object.entries(tools).filter(([id]) =>
            !isClient || available.some(item => item.id === id))
          if (!entries.length) return null
          return <section className="agent-group" key={title}>
            <h2>{title}</h2>
            <ul className="agent-grid">
              {entries.map(([id, details]) => (
                <AgentCard key={id} details={details} guide={agentGuide[id]}
                  to={available.find(item => item.id === id)?.to}
                  needsCase={canConsult && (id === 'juridico' || (id === 'contradicciones' && isStaff))} />
              ))}
            </ul>
          </section>
        })}
      </>}
      {agents && agentId && !agent && <p role="status" className="mt-3">Esta herramienta no está habilitada para tu cuenta.</p>}
      {agent && <AgentForm key={location.key} agent={agent.id} roles={roles}
        followUp={agent.id === 'consultas' && roles.includes('Cliente') ? location.state?.followUp : null} />}
      {agents && !agentId && roles.some(role => ['Administrador', 'Auditor'].includes(role)) &&
        <><Audit key={auditFolio ?? ''} initialFolio={auditFolio} /><GeneralAudit /></>}
    </section>
  )
}

function AgentCard({ details: [icon, description, actionLabel], guide: [name, method, allowedRoles], to, needsCase }) {
  const content = <>
    <span className="agent-icon" aria-hidden="true">{icon}</span>
    <span className="agent-method">{method}</span>
    <h3>{name}</h3>
    <p>{description}</p>
  </>

  return <li>{to ? <Link className="agent-tile" to={to}>
    {content}
    <span className="agent-tile-action">{actionLabel}<span aria-hidden="true">&rarr;</span></span>
  </Link> : <article className="agent-tile agent-tile-restricted">
    {content}
    <p className="agent-tile-action">{needsCase ? 'Requiere un expediente autorizado' : `Disponible para ${allowedRoles}`}</p>
  </article>}</li>
}

function Input({ spec }) {
  const [name, label, value, type = 'text', maxLength] = spec
  return (
    <label className="grid gap-1 font-semibold">
      {label}
      {type === 'textarea' ? <textarea className={control} name={name} defaultValue={value} rows={3} maxLength={maxLength} required />
          : Array.isArray(type) ? <select className={control} name={name} defaultValue={value} required>
            {value === '' && <option value="">Elegí una opción</option>}
            {type.map(item => <option key={item}>{item}</option>)}
          </select>
          : <input className={control} type={type} name={name} defaultValue={value} maxLength={maxLength}
            inputMode={name === 'monto' ? 'decimal' : undefined} required />}
    </label>
  )
}

function Audit({ initialFolio }) {
  const [query, setQuery] = useState(() => initialFolio ? new URLSearchParams({ folio: initialFolio }).toString() : null)
  const [open, setOpen] = useState(Boolean(initialFolio))
  const [folio, setFolio] = useState(initialFolio ?? '')
  const summary = useRef(null)
  const { data, error } = useRead(query === null ? null : `bitacora?${query}`)
  useEffect(() => {
    if (initialFolio) summary.current?.focus()
  }, [initialFolio])
  const names = { juridico: 'Asistente jurídico', contradicciones: 'Detector de contradicciones',
    consultas: 'Triaje de consultas', facturas: 'Lector de facturas', conversion: 'Contable multimoneda',
    reportes: 'Analista de reportes', privacidad: 'Asistente de privacidad', comunicados: 'Generador de comunicados' }
  function filter(event) {
    event.preventDefault()
    const entries = [...new FormData(event.currentTarget)].filter(([, value]) => value)
    setQuery(new URLSearchParams(entries).toString())
  }
  return <details className="work-card" open={open} onToggle={event => {
    setOpen(event.currentTarget.open)
    if (event.currentTarget.open) setQuery(previous => previous ?? '')
  }}>
    <summary className="work-heading cursor-pointer" ref={summary}>Bitácora de agentes</summary>
    <form onSubmit={filter} onReset={() => { setFolio(''); setQuery('') }} className="my-3 flex flex-wrap items-end gap-3">
      <label>Desde<input className={control} type="date" name="desde" /></label>
      <label>Hasta<input className={control} type="date" name="hasta" /></label>
      <label>Estado<select className={control} name="estado"><option value="">Todos</option>
        <option value="completada">Completada</option><option value="pendiente">Pendiente</option><option value="error">Error</option>
      </select></label>
      <label>Agente<select className={control} name="agente"><option value="">Todos</option>
        {Object.entries(names).map(([key, label]) => <option key={key} value={key === 'juridico' ? 'asistente_juridico' : key}>{label}</option>)}
      </select></label>
      <label>Folio<input className={control} name="folio" inputMode="numeric" pattern="[1-9][0-9]{0,18}" maxLength={19}
        value={folio} onChange={event => setFolio(event.target.value)} /></label>
      <button className={action}>Filtrar</button>
      <button type="reset" className="work-secondary">Limpiar</button>
    </form>
    {error && <p role="alert">{error}</p>}
    {query !== null && !data && !error && <p role="status">Cargando ejecuciones…</p>}
    {data?.length === 0 && <p role="status">No hay ejecuciones que coincidan con los filtros.</p>}
    {data?.map(row => <details className="border-t border-line py-2" key={row.folio} open={initialFolio === row.folio || undefined}>
      <summary className="cursor-pointer font-semibold">#{row.folio} · {names[row.agente === 'asistente_juridico' ? 'juridico' : row.agente] ?? row.agente} · {row.estado}</summary>
      <p className="text-sm text-silver">{ticketTime.format(new Date(row.fecha))} · Cuenta #{row.actor} · {row.rol}</p>
      <p>{row.resumen}</p>
    </details>)}
  </details>
}

const auditActions = {
  inicio_sesion: 'Inicio de sesión', acceso_fallido: 'Acceso fallido',
  cierre_sesion: 'Cierre de sesión', apertura_cita: 'Apertura de cita',
  cambio_rol_activo: 'Cambio de rol activo', asignacion_rol: 'Asignación de rol',
  retiro_rol: 'Retiro de rol', desactivacion_usuario: 'Desactivación de cuenta',
  aprobacion_factura: 'Aprobación de factura', aprobacion_comunicado: 'Aprobación de comunicado',
  baja_cuenta: 'Baja de cuenta',
}

function GeneralAudit() {
  const [query, setQuery] = useState(null)
  const { data, error } = useRead(query === null ? null : `auditoria-general?${query}`)
  return <details className="work-card" onToggle={event => {
    if (event.currentTarget.open) setQuery(current => current ?? '')
  }}>
    <summary className="work-heading cursor-pointer">Auditoría general</summary>
    <form className="my-3 flex flex-wrap items-end gap-3" onReset={() => setQuery('')} onSubmit={event => {
      event.preventDefault()
      const values = [...new FormData(event.currentTarget)].filter(([, value]) => value)
      setQuery(new URLSearchParams(values).toString())
    }}>
      <label>Desde<input className={control} name="desde" type="date" /></label>
      <label>Hasta<input className={control} name="hasta" type="date" /></label>
      <label>Acción<select className={control} name="accion"><option value="">Todas</option>
        {Object.entries(auditActions).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
      </select></label>
      <label>Folio<input className={control} name="folio" inputMode="numeric" pattern="[1-9][0-9]{0,18}" maxLength={19} /></label>
      <button className={action}>Filtrar</button>
      <button type="reset" className="work-secondary">Limpiar</button>
    </form>
    {error && <p role="alert">{error}</p>}
    {query !== null && !data && !error && <p role="status">Cargando eventos&hellip;</p>}
    {data?.length === 0 && <p role="status">No hay eventos que coincidan con los filtros.</p>}
    {data?.length > 0 && <div className="overflow-x-auto">
      <table className="w-full text-left text-sm [&_td]:p-2 [&_th]:p-2">
        <caption className="sr-only">Hasta 100 eventos de auditoría</caption>
        <thead><tr>{['Folio', 'Acción', 'Cuenta', 'Recurso', 'IP', 'Fecha'].map(label =>
          <th key={label} scope="col">{label}</th>)}</tr></thead>
        <tbody>{data.map(row => <tr key={row.folio} className="border-t border-line">
          <td>{row.folio}</td><td>{auditActions[row.accion]}</td><td>{row.actor ?? 'Sin identificar'}</td>
          <td>{row.recurso}</td><td>{row.ip ?? 'Sin dato'}</td><td>{ticketTime.format(new Date(row.fecha))}</td>
        </tr>)}</tbody>
      </table>
    </div>}
  </details>
}

function AgentForm({ agent, roles, followUp }) {
  const withCase = agent === 'facturas' || agent === 'consultas'
  const { data: cases, error: caseError } = useRead(withCase ? 'expedientes' : null)
  const [selection, setSelection] = useState('')
  const followUpCase = followUp && cases?.find(item => item.code === followUp.code)
  const code = followUp ? followUpCase?.code : selection || cases?.[0]?.code
  const draftMessage = followUpCase
    ? `${followUp.question}\n\nFecha de referencia: ${followUp.date}\nFolio de la consulta jurídica: ${followUp.folio}`
    : ''
  const [revision, setRevision] = useState(0)
  const path = withCase && code ? `${agent}/${encodeURIComponent(code)}` : agent === 'comunicados' ? agent : null
  const { data: items, error: listError } = useRead(path, revision)
  const { data: approvals, error: approvalsError } = useRead(agent === 'reportes' ? 'aprobaciones' : null, revision)
  const [result, setResult] = useState()
  const [invoice, setInvoice] = useState({ fields: {}, revision: 0 })
  const [status, setStatus] = useState({ busy: false })
  const [followUpSent, setFollowUpSent] = useState(false)
  const canReply = roles.some(role => ['Colaborador', 'Administrador'].includes(role))

  async function readInvoiceFile(event) {
    const input = event.currentTarget
    const file = input.files?.[0]
    if (!file) return
    input.value = ''
    setStatus({ busy: true })
    try {
      if (file.name.toLowerCase().endsWith('.json')) {
        if (!file.size || file.size > 8192) throw new Error('Elegí un JSON de hasta 8 KB con los campos de la factura.')
        const text = await file.text()
        let fields
        try {
          fields = JSON.parse(text)
        } catch {
          throw new Error('El archivo JSON no se pudo leer.')
        }
        if (!fields || !forms.facturas.every(([key]) => typeof fields[key] === 'string')) {
          throw new Error('El JSON debe incluir todos los campos del formulario como texto.')
        }
        setInvoice(previous => ({ fields, source: { name: file.name, text },
          revision: previous.revision + 1 }))
        setResult(undefined)
        setStatus({ message: 'Campos importados del JSON. Revisalos antes de guardar la factura.' })
        return
      }
      const extension = file.name.toLowerCase().split('.').at(-1)
      const type = Object.hasOwn(invoiceMedia, extension) ? invoiceMedia[extension] : null
      if (!type || !file.size || file.size > 10 * 1024 * 1024) {
        throw new Error('Elegí una factura XML, PDF, JPG o PNG de hasta 10 MiB.')
      }
      const { campos, avisos } = await apiRequest(`agentes/facturas/${encodeURIComponent(code)}/extraer`, {
        method: 'POST', headers: { 'Content-Type': type }, body: file,
      })
      const source = type === 'application/xml'
        ? { name: file.name, text: await file.slice(0, 128 * 1024).text(), partial: file.size > 128 * 1024 }
        : { name: file.name, media: file.slice(0, file.size, type) }
      setInvoice(previous => ({ fields: campos, source, revision: previous.revision + 1 }))
      setResult(undefined)
      setStatus({ message: 'Revisá los campos extraídos contra la factura original antes de guardar.', warnings: avisos })
    } catch (error) {
      setStatus({ error: error.message })
    }
  }

  async function submit(event, path, extra = {}) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = new FormData(form)
    const indicators = fields.getAll('indicadores')
    fields.delete('indicadores')
    const { confirmar, ...values } = Object.fromEntries(fields)
    setStatus({ busy: true })
    setResult(undefined)
    try {
      const response = await post(path, { ...values, ...extra,
        ...(['facturas/confirmar', 'facturas/anular', 'consultas/responder', 'comunicados/guardar'].includes(path) && { confirmar: confirmar === 'true' }),
        ...(path === 'reportes' && { indicadores: indicators }),
        ...(withCase && { expediente: code }),
      })
      if (['conversion', 'reportes', 'privacidad'].includes(agent) || response?.analisis_ia) setResult(response)
      setRevision(value => value + 1)
      let message = 'Operación completada.'
      if (path === 'facturas') {
        message = response.estado === 'pendiente_revision'
          ? 'Factura pendiente de verificación. Consultá el resultado de Hacienda y, si está en dólares, la tasa aplicada.'
          : 'Factura guardada como borrador. Podés confirmar el registro después de revisar los importes.'
      }
      if (path === 'facturas/confirmar') message = 'Factura confirmada en LexiNorma.'
      if (path === 'facturas/anular') message = 'Factura anulada en LexiNorma.'
      if (path === 'consultas') {
        form.reset()
        if (followUp) setFollowUpSent(true)
        message = `Consulta registrada con el folio ${response.id}.`
      }
      if (path === 'consultas/responder') message = 'Respuesta publicada en el ticket.'
      if (path === 'consultas/estado') message = response.estado === 'cerrado' ? 'Ticket cerrado.' : 'Ticket en atención.'
      if (path === 'comunicados') {
        form.reset()
        message = `Borrador guardado con el folio ${response.id}.`
      }
      if (path === 'comunicados/guardar') {
        message = response.estado === 'aprobado' ? 'Comunicado aprobado en el panel.'
          : response.estado === 'descartado' ? 'Comunicado descartado.' : 'Borrador actualizado.'
      }
      setStatus({ message })
    } catch (error) {
      setStatus({ busy: false, error: error.message })
    }
  }

  return <div className="mt-5 grid gap-5">
    {agent === 'conversion' && <>
      <CurrencySummary />
      <ProviderQuery provider="bccr" readOnly={!canReply} />
    </>}
    {agent === 'facturas' && canReply && <ProviderQuery provider="hacienda" />}
    {withCase && cases?.length > 0 && <label className="grid gap-1 font-semibold">
      Expediente
      <select className={control} disabled={status.busy || Boolean(followUp)} value={code ?? ''} onChange={event => {
        setSelection(event.target.value)
        if (agent === 'facturas') setInvoice(previous => ({ fields: {}, revision: previous.revision + 1 }))
        setResult(undefined)
        setStatus({ busy: false })
      }}>
        {followUp && !followUpCase && <option value="">Expediente no disponible</option>}
        {cases.map(item => <option value={item.code} key={item.code}>{item.code} — {item.title}</option>)}
      </select>
    </label>}
    {withCase && cases?.length === 0 && <p>No hay expedientes asignados a tu cuenta.</p>}
    {(caseError || listError) && <p role="alert">{caseError || listError}</p>}
    {followUp && cases && <div className="work-inset grid gap-2 p-4">
      <p>{followUpSent ? 'Podés seguir la respuesta en el historial de este expediente.'
        : followUpCase ? 'Revisá la pregunta antes de enviarla al equipo del expediente.'
        : 'El expediente de la consulta original ya no está disponible para tu cuenta.'}</p>
      <Link className="w-fit text-focus underline" to="/panel/agentes/consultas" replace state={null}>Empezar una consulta nueva</Link>
    </div>}
    {agent === 'facturas' && code && <div className="grid gap-2">
      <label className="grid gap-1">Importar factura XML, PDF, JPG o PNG (hasta 10 MiB) o JSON (hasta 8 KiB)
        <input type="file" accept=".xml,.pdf,.jpg,.jpeg,.png,.json" className={control} onChange={readInvoiceFile} disabled={status.busy} />
      </label>
    </div>}
    <div className={invoice.source ? 'grid items-start gap-4 lg:grid-cols-2' : undefined}>
    {agent === 'facturas' && invoice.source && <InvoiceSource key={invoice.revision} source={invoice.source} />}
    {(!withCase || code) && !followUpSent && <form className="grid min-w-0 gap-3" onSubmit={event => submit(event, agent)}>
      {agent === 'privacidad' && <p className="text-silver">Describí los campos y para qué se solicitan. Omití nombres y valores personales de las respuestas.</p>}
      {forms[agent].map(spec => agent === 'facturas'
        ? <Input key={`${spec[0]}-${invoice.revision}`} spec={[spec[0], spec[1], invoice.fields[spec[0]] ?? '', spec[3]]} />
        : <Input key={spec[0]} spec={followUpCase
          ? [spec[0], spec[1], spec[0] === 'asunto' ? 'Revisión de consulta jurídica' : draftMessage, spec[3], spec[4]]
          : agent === 'conversion' && spec[0] === 'fecha'
            ? [spec[0], spec[1], referenceDate.format(new Date()), spec[3]]
            : spec} />)}
      {agent === 'reportes' && <fieldset className="work-inset grid gap-2 p-4">
        <legend className="px-1 font-semibold">Indicadores del reporte</legend>
        {reportIndicators.map(([id, label]) => <label key={id} className="flex items-center gap-2">
          <input type="checkbox" name="indicadores" value={id} defaultChecked />{label}
        </label>)}
      </fieldset>}
      <button className={action} disabled={status.busy}>{labels[agent]}</button>
    </form>}
    </div>
    {status.error && <p role="alert" className="text-focus">{status.error}</p>}
    {status.warnings?.length > 0 && <ul aria-label="Avisos de importación" className="list-disc pl-5 text-focus">
      {status.warnings.map(warning => <li key={warning}>{warning}</li>)}
    </ul>}
    {(status.busy || status.message) && <p role="status">{status.busy ? 'Procesando…' : status.message}</p>}
    {result && agent === 'reportes' && <ReportResult report={result} />}
    {agent === 'reportes' && <ApprovalArchive data={approvals} error={approvalsError} />}
    {result && agent === 'privacidad' && <PrivacyFindings result={result} />}
    {result && agent === 'conversion' && <ConversionResult result={result} />}
    {result && !['reportes', 'privacidad', 'conversion'].includes(agent) && <Result data={result} />}
    {agent === 'consultas' && code && !items && !listError && <p role="status">Cargando consultas…</p>}
    {agent === 'consultas' && items && <TicketQueue key={code} tickets={items} canReply={canReply}
      busy={status.busy} onSubmit={submit} />}
    {agent === 'comunicados' && !items && !listError && <p role="status">Cargando comunicados…</p>}
    {agent === 'comunicados' && items && <AnnouncementArchive items={items} busy={status.busy} onSubmit={submit} />}
    {agent === 'facturas' && code && !items && !listError && <p role="status">Cargando facturas…</p>}
    {agent === 'facturas' && items && <InvoiceQueue key={code} invoices={items}
      canConfirm={roles.includes('Colaborador')} canVoid={canReply} busy={status.busy} onSubmit={submit} />}
  </div>
}

const invoiceStates = ['pendiente_revision', 'borrador', 'confirmada', 'anulada']

const approvalLabels = {
  confirmar_factura: 'Factura confirmada',
  aprobar_comunicado: 'Comunicado aprobado',
  descartar_comunicado: 'Comunicado descartado',
}

function ApprovalArchive({ data, error }) {
  return <section className="work-card grid gap-3" aria-labelledby="approval-history-title">
    <div>
      <h2 className="work-heading" id="approval-history-title">Registro de decisiones humanas</h2>
      <p className="text-sm text-silver">Hasta 100 decisiones de facturas y comunicados.</p>
    </div>
    {error && <p role="alert" className="text-focus">No se pudo cargar el registro de decisiones.</p>}
    {!data && !error && <p role="status" className="text-silver">Cargando decisiones…</p>}
    {data?.length === 0 && <p role="status" className="text-silver">Todavía no hay decisiones registradas.</p>}
    {data?.length > 0 && <ol className="grid gap-2">
      {data.map(item => <li key={item.folio} className="work-inset grid gap-1 p-3">
        <p className="font-semibold">{approvalLabels[item.decision] ?? item.decision}</p>
        <p className="text-sm">{item.tipo === 'factura'
          ? `Factura ${item.numero_factura ?? item.recurso_id} · ${item.emisor ?? 'Emisor no disponible'}${item.codigo_caso ? ` · ${item.codigo_caso}` : ''}`
          : `Comunicado #${item.recurso_id}`}</p>
        <p className="text-sm text-silver">{item.responsable ?? 'Cuenta anterior'} · {ticketTime.format(new Date(item.fecha))}</p>
        {item.comentario && <p className="text-sm"><strong>Justificación:</strong> {item.comentario}</p>}
      </li>)}
    </ol>}
  </section>
}

function InvoiceQueue({ invoices, canConfirm, canVoid, busy, onSubmit }) {
  const [state, setState] = useState('')
  const [search, setSearch] = useState('')
  const query = searchText(search)
  const matches = item => (!state || item.estado === state) &&
    (!query || [item.emisor, item.numero, item.id].some(value => searchText(String(value ?? '')).includes(query)))
  const visibleCount = invoices.filter(matches).length
  return <section className="work-card grid gap-4" aria-labelledby="invoice-queue-title">
    <h2 id="invoice-queue-title" className="work-heading">Facturas del expediente</h2>
    {invoices.length > 0 && <>
      <div className="agent-status-filters" role="group" aria-label="Filtrar facturas por estado">
        {['', ...invoiceStates].map(value => <button type="button" className="work-secondary" key={value}
          aria-pressed={state === value} onClick={() => setState(value)}>
          {value ? statuses[value] : 'Todas'}
          <span className="agent-status-count">{value ? invoices.filter(item => item.estado === value).length : invoices.length}</span>
        </button>)}
      </div>
      <label className="grid max-w-md gap-1">Buscar por emisor, número o folio
        <input type="search" className={control} value={search} onChange={event => setSearch(event.target.value)} />
      </label>
    </>}
    <p role="status" className="text-sm text-silver">{invoices.length === 0 ? 'Todavía no hay facturas en este expediente.'
      : visibleCount ? `${visibleCount} de ${invoices.length} facturas cargadas` : 'Ninguna factura coincide con los filtros.'}</p>
    <ul className="grid gap-3">
      {invoices.map(item => <li key={item.id} hidden={!matches(item)}>
        <article className="work-inset grid gap-3 p-4">
          <header className="flex flex-wrap items-start justify-between gap-2">
            <div><p className="work-kicker">Factura {item.numero} · Folio {item.id}</p>
              <h3 className="work-heading">{item.emisor}</h3></div>
            <p className="font-semibold text-focus">{statuses[item.estado] ?? item.estado}</p>
          </header>
          {item.estado === 'pendiente_revision' && <p className="text-sm text-silver">
            {item.validacion !== 'encontrado'
              ? 'Revisá el resultado de Hacienda antes de continuar con este comprobante.'
              : 'Verificá que el comprobante tenga una tasa de cambio disponible.'}
          </p>}
          <Result data={item} hidden={['id', 'emisor', 'numero', 'estado', 'fecha_anulacion']} />
          {item.fecha_anulacion && <p className="text-sm text-silver">Anulada el {ticketTime.format(new Date(item.fecha_anulacion))}</p>}
          {item.estado === 'borrador' && canConfirm &&
            <form onSubmit={event => onSubmit(event, 'facturas/confirmar', { id: item.id })}>
              <Input spec={['comentario', 'Justificación de revisión', '', 'textarea', 500]} />
              <Confirm name="confirmar" label="Revisé los importes" button="Confirmar factura" busy={busy} />
            </form>}
          {canVoid && item.estado !== 'anulada' && <details>
            <summary className="cursor-pointer font-semibold text-focus">Anular en LexiNorma</summary>
            <form className="mt-3 grid gap-3" onSubmit={event => onSubmit(event, 'facturas/anular', { id: item.id })}>
              <Input spec={['motivo', 'Motivo de anulación', '', 'textarea', 500]} />
              <Confirm name="confirmar" label="Confirmo la anulación interna" button="Registrar anulación" busy={busy} />
            </form>
          </details>}
        </article>
      </li>)}
    </ul>
  </section>
}

function InvoiceSource({ source }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    if (!source.media) return
    const objectUrl = URL.createObjectURL(source.media)
    setUrl(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [source.media])
  return <section className="work-inset grid min-w-0 gap-2 p-4">
    <h3 className="font-semibold">Comprobante original</h3>
    <p className="break-words text-sm text-silver">{source.name}</p>
    {source.text !== undefined && <pre tabIndex={0} aria-label="Contenido del comprobante"
      className="max-h-96 overflow-auto whitespace-pre-wrap break-all text-sm">{source.text}</pre>}
    {source.partial && <p className="text-sm text-silver">Vista parcial del XML.</p>}
    {url && (source.media.type === 'application/pdf'
      ? <>
        <a className="text-focus underline" href={url} target="_blank" rel="noopener noreferrer">Abrir PDF en otra pestaña</a>
        <iframe className="h-96 w-full rounded-md" src={url} title="Vista previa del comprobante PDF" />
      </>
      : <img className="max-h-96 w-full object-contain" src={url} alt="Imagen del comprobante original" />)}
  </section>
}

const ticketTime = new Intl.DateTimeFormat('es-CR', {
  timeZone: 'America/Costa_Rica', dateStyle: 'medium', timeStyle: 'short',
})
const ticketCategories = { facturacion: 'Facturación', documentacion: 'Documentación', general: 'General' }
const ticketStates = ['nuevo', 'en_atencion', 'respondido', 'cerrado']
const searchText = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()

function TicketQueue({ tickets, canReply, busy, onSubmit }) {
  const [state, setState] = useState('')
  const [priority, setPriority] = useState('')
  const [search, setSearch] = useState('')
  const query = searchText(search)
  const matches = ticket => (!state || ticket.estado === state) &&
    (!canReply || !priority || ticket.prioridad === priority) &&
    (!query || searchText(ticket.asunto).includes(query) || String(ticket.id) === query)
  const visible = tickets.filter(matches)
  return <section className="work-card grid gap-4" aria-labelledby="ticket-queue-title">
    <div>
      <h2 id="ticket-queue-title" className="work-heading">{canReply ? 'Bandeja del expediente' : 'Mis consultas'}</h2>
      {tickets.length > 0 && <p className="text-sm text-silver">Hasta 100 consultas del expediente.</p>}
    </div>
    {tickets.length > 0 && <>
      <div className="agent-status-filters" role="group" aria-label="Filtrar por estado">
        {['', ...ticketStates].map(value => <button type="button" className="work-secondary"
          key={value} aria-pressed={state === value} onClick={() => setState(value)}>
          {value ? statuses[value] : 'Todas'}
          <span className="agent-status-count">{value ? tickets.filter(ticket => ticket.estado === value).length : tickets.length}</span>
        </button>)}
      </div>
      <div className="ticket-search">
        <label className="grid gap-1">Buscar por asunto o folio
          <input type="search" className={control} value={search} onChange={event => setSearch(event.target.value)} />
        </label>
        {canReply && <label className="grid gap-1">Prioridad
          <select className={control} value={priority} onChange={event => setPriority(event.target.value)}>
            <option value="">Todas</option>
            <option value="alta">Alta</option>
            <option value="media">Media</option>
            <option value="baja">Baja</option>
          </select>
        </label>}
      </div>
    </>}
    <p role="status" className="text-sm text-silver">{tickets.length === 0
      ? 'Todavía no hay consultas en este expediente.'
      : visible.length ? `${visible.length} de ${tickets.length} consultas` : 'Ninguna consulta coincide con los filtros.'}</p>
    <ul className="grid gap-3">
      {tickets.map(ticket => <li key={ticket.id} hidden={!matches(ticket)}>
        <TicketCard ticket={ticket} canReply={canReply} busy={busy}
          onReply={event => onSubmit(event, 'consultas/responder', { id: ticket.id })}
          onAdvance={(event, accion) => onSubmit(event, 'consultas/estado', { id: ticket.id, accion })} />
      </li>)}
    </ul>
  </section>
}

function AnnouncementArchive({ items, busy, onSubmit }) {
  const [state, setState] = useState('')
  const matches = item => !state || item.estado === state
  const visible = items.filter(matches).length
  return <section className="work-card grid gap-4" aria-labelledby="announcement-archive">
    <h2 className="work-heading" id="announcement-archive">Historial de comunicados</h2>
    {items.length > 0 && <div className="agent-status-filters" role="group" aria-label="Filtrar comunicados por estado">
      {['', 'borrador', 'aprobado', 'descartado'].map(value => <button type="button" className="work-secondary"
        key={value} aria-pressed={state === value} onClick={() => setState(value)}>
        {value ? statuses[value] : 'Todos'}
        <span className="agent-status-count">{value ? items.filter(item => item.estado === value).length : items.length}</span>
      </button>)}
    </div>}
    <p role="status" className="text-sm text-silver">{items.length === 0 ? 'Todavía no hay comunicados guardados.'
      : visible ? `${visible} de ${items.length} comunicados cargados` : 'No hay comunicados en este estado.'}</p>
    <ul className="grid gap-3">
      {items.map(item => <li key={item.id} hidden={!matches(item)}>
        <AnnouncementCard key={JSON.stringify([item.texto, item.estado])} item={item} busy={busy}
          onSave={event => onSubmit(event, 'comunicados/guardar', { id: item.id, texto_original: item.texto })} />
      </li>)}
    </ul>
  </section>
}

function AnnouncementCard({ item, busy, onSave }) {
  const [decision, setDecision] = useState('guardar')
  const buttons = { guardar: 'Guardar borrador', aprobar: 'Registrar aprobación', descartar: 'Registrar descarte' }
  return <article className="work-inset grid gap-3 p-4" aria-labelledby={`comunicado-${item.id}`}>
    <header className="flex flex-wrap justify-between gap-2">
      <div>
        <p className="work-kicker">Folio {item.id}</p>
        <h3 className="work-heading break-words" id={`comunicado-${item.id}`}>{item.texto.trim().split('\n', 1)[0].slice(0, 100)}</h3>
      </div>
      <span className="text-sm text-silver">{statuses[item.estado]}</span>
    </header>
    {item.estado === 'borrador' ? <form className="grid gap-3" onSubmit={onSave}>
      <label className="grid gap-1">Texto del comunicado
        <textarea className={control} name="texto" rows={6} maxLength={5000} defaultValue={item.texto} required
          disabled={decision === 'descartar'} />
      </label>
      <label className="grid gap-1">Acción
        <select className={control} name="accion" value={decision} onChange={event => setDecision(event.target.value)}>
          <option value="guardar">Guardar cambios</option>
          <option value="aprobar">Aprobar para uso institucional</option>
          <option value="descartar">Descartar borrador</option>
        </select>
      </label>
      {decision !== 'guardar' && <fieldset className="grid gap-2" key={decision}>
        <legend className="font-semibold">Revisión humana</legend>
        <Input spec={['comentario', 'Comentario de revisión', '', 'textarea', 500]} />
        <label className="flex items-center gap-2">
          <input name="confirmar" type="checkbox" value="true" required />
          {decision === 'aprobar' ? 'Revisé el texto y confirmo su aprobación.' : 'Confirmo que quiero descartar este borrador.'}
        </label>
      </fieldset>}
      <button className="work-primary w-fit" disabled={busy}>{buttons[decision]}</button>
    </form> : <>
      <p className="whitespace-pre-wrap">{item.texto}</p>
      {item.fecha_revision && <p className="text-sm text-silver">
        Revisado el <time dateTime={item.fecha_revision}>{ticketTime.format(new Date(item.fecha_revision))}</time>
        {item.revisado_por && ` por la cuenta #${item.revisado_por}`}
      </p>}
      {item.comentario_revision && <p className="text-sm"><strong>Comentario de revisión</strong> · {item.comentario_revision}</p>}
      {item.estado === 'aprobado' && <a className="work-secondary w-fit"
        href={`data:text/plain;charset=utf-8,${encodeURIComponent(item.texto)}`}
        download={`lexinorma-comunicado-${item.id}.txt`}>Descargar texto aprobado</a>}
    </>}
  </article>
}

function TicketCard({ ticket, canReply, busy, onReply, onAdvance }) {
  return <article className="work-inset grid gap-3 p-4" aria-labelledby={`consulta-${ticket.id}`}>
    <header className="flex flex-wrap items-start justify-between gap-2">
      <div>
        <p className="work-kicker">Consulta · Folio {ticket.id}</p>
        <h3 id={`consulta-${ticket.id}`} className="font-semibold">{ticket.asunto}</h3>
        {ticket.fecha_creacion && <time className="text-sm text-silver" dateTime={ticket.fecha_creacion}>
          {ticketTime.format(new Date(ticket.fecha_creacion))}
        </time>}
      </div>
      <span className="text-sm font-semibold">{statuses[ticket.estado] ?? ticket.estado}</span>
    </header>
    <p className="whitespace-pre-wrap">{ticket.mensaje}</p>
    {canReply && <p className="text-sm text-silver">
      Prioridad <strong>{ticket.prioridad}</strong> · {ticketCategories[ticket.categoria] ?? 'General'}
    </p>}
    {(ticket.historial_respuestas?.length > 0 || ticket.respuesta_enviada) && <section className="border-t border-line pt-3">
      <h4 className="font-semibold">Historial de respuestas</h4>
      <ol className="mt-2 grid gap-3">
        {(ticket.historial_respuestas?.length ? ticket.historial_respuestas : [{
          texto: ticket.respuesta_enviada, fecha: ticket.fecha_respuesta,
        }]).map((reply, index) => <li key={`${reply.fecha}-${index}`} className="work-inset p-3">
          {reply.fecha && <time className="text-sm text-silver" dateTime={reply.fecha}>
            Respuesta {index + 1} · {ticketTime.format(new Date(reply.fecha))}
          </time>}
          <p className="mt-1 whitespace-pre-wrap">{reply.texto}</p>
        </li>)}
      </ol>
    </section>}
    {canReply && ticket.estado === 'nuevo' && <form onSubmit={event => onAdvance(event, 'iniciar')}>
      <button className={action} disabled={busy}>Iniciar atención</button>
    </form>}
    {canReply && ticket.estado === 'en_atencion' && <form className="grid gap-2 border-t border-line pt-3" onSubmit={onReply}>
      <Input spec={['respuesta', 'Borrador interno de la respuesta', ticket.respuesta_sugerida_ia, 'textarea', 3000]} />
      <Confirm label="Revisé la respuesta" button="Publicar en el ticket" busy={busy} name="confirmar" />
    </form>}
    {canReply && ticket.estado === 'respondido' && <form onSubmit={event => onAdvance(event, 'cerrar')}>
      <button className="work-secondary" disabled={busy}>Cerrar ticket</button>
    </form>}
    {canReply && ticket.estado === 'respondido' && <form onSubmit={event => onAdvance(event, 'continuar')}>
      <button className="work-secondary" disabled={busy}>Continuar atención y agregar respuesta</button>
    </form>}
  </article>
}

function Confirm({ label, button, busy, name }) {
  return <div className="flex flex-wrap items-center gap-3">
    <label className="flex items-center gap-2"><input type="checkbox" name={name} value="true" required />{label}</label>
    <button className={action} disabled={busy}>{button}</button>
  </div>
}

function ProviderQuery({ provider, readOnly }) {
  const bccr = provider === 'bccr'
  const [status, setStatus] = useState({})
  async function lookup(event) {
    event.preventDefault()
    const body = Object.fromEntries(new FormData(event.currentTarget))
    setStatus({ busy: true })
    try {
      const result = await apiRequest(`integraciones/${provider}`, readOnly ? undefined : {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      })
      setStatus({ result })
    } catch (error) {
      setStatus({ error: error.status === 503
        ? bccr ? 'No hay una lectura disponible.' : 'Verificación pendiente. Hacienda no pudo completar la consulta.'
        : error.message })
    }
  }
  const result = status.result
  return <section className="grid gap-3 rounded-md border border-line bg-obsidiana p-4">
    <h3 className="font-semibold">{bccr ? 'Banco Central de Costa Rica' : 'Ministerio de Hacienda'}</h3>
    <form onSubmit={lookup} className="grid gap-2">
      {!bccr && <>
        <label className="grid gap-1 font-semibold">Tipo de identificación
          <select name="tipo_identificacion" className={control} defaultValue="juridica">
            <option value="fisica">Cédula física</option>
            <option value="juridica">Cédula jurídica</option>
            <option value="dimex">DIMEX</option>
            <option value="nite">NITE</option>
          </select>
        </label>
        <label className="grid gap-1 font-semibold">Identificación
          <input name="identificacion" className={control} inputMode="numeric" pattern="[0-9]{9,12}" maxLength={12} required />
        </label>
      </>}
      <button className={action} disabled={status.busy}>{bccr ? 'Consultar tipo de cambio' : 'Validar identificación'}</button>
    </form>
    {status.busy && <p role="status">Consultando…</p>}
    {status.error && <p role="alert" className="text-focus">{status.error}</p>}
    {result && <div role="status">{bccr ? <BccrReading reading={result} /> : <Result data={{
      estado: result.estado, fuente: result.fuente,
      fecha_consulta: result.fecha_consulta && ticketTime.format(new Date(result.fecha_consulta)),
      situacion_tributaria: result.situacion?.estado, moroso: result.situacion?.moroso, omiso: result.situacion?.omiso,
    }} />}</div>}
  </section>
}

const bccrRateFormat = new Intl.NumberFormat('es-CR', { maximumFractionDigits: 4 })
const amountFormat = new Intl.NumberFormat('es-CR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

function ConversionResult({ result }) {
  const operation = result.operacion === 'compra' ? 'Compra' : 'Venta'
  const previous = result.fecha !== result.fecha_solicitada
  return <section className="work-card work-stack" aria-labelledby="conversion-title">
    <h2 className="work-heading" id="conversion-title">Resultado de la conversión</h2>
    <dl className="grid gap-3 sm:grid-cols-2">
      <div className="work-inset p-4"><dt className="text-sm text-silver">Monto en dólares</dt>
        <dd className="font-editorial text-3xl">USD {amountFormat.format(result.usd)}</dd></div>
      <div className="work-inset p-4"><dt className="text-sm text-silver">Equivalente en colones</dt>
        <dd className="font-editorial text-3xl text-focus">CRC {amountFormat.format(result.crc)}</dd></div>
      <div><dt className="text-sm text-silver">Tasa de {operation.toLowerCase()}</dt>
        <dd>{bccrRateFormat.format(result.tasa)} CRC por USD</dd></div>
      <div><dt className="text-sm text-silver">Fuente</dt><dd>{result.fuente}</dd></div>
      <div><dt className="text-sm text-silver">Fecha solicitada</dt>
        <dd><time dateTime={result.fecha_solicitada}>{displayRateDate(result.fecha_solicitada)}</time></dd></div>
      <div><dt className="text-sm text-silver">Fecha de la tasa</dt>
        <dd><time dateTime={result.fecha}>{displayRateDate(result.fecha)}</time></dd></div>
    </dl>
    {previous && <p className="work-inset p-3 text-sm">Se aplicó una lectura anterior a la fecha solicitada.</p>}
    {result.nota_ia && <p className="text-sm text-silver"><strong>Nota de IA</strong> · {result.nota_ia}</p>}
  </section>
}

function displayRateDate(value) {
  const [year, month, day] = value.split('-')
  return `${day}/${month}/${year}`
}

function BccrReading({ reading }) {
  const date = displayRateDate(reading.fecha)
  return <div className="grid gap-3">
    <dl className="grid grid-cols-2 gap-3">
      <div className="work-inset p-3">
        <dt className="text-sm text-silver">Compra</dt>
        <dd className="font-semibold">{bccrRateFormat.format(Number(reading.compra))} CRC por USD</dd>
      </div>
      <div className="work-inset p-3">
        <dt className="text-sm text-silver">Venta</dt>
        <dd className="font-semibold">{bccrRateFormat.format(Number(reading.venta))} CRC por USD</dd>
      </div>
    </dl>
    <p className="text-sm text-silver">
      {reading.fuente} · {reading.desactualizada || reading.aviso ? 'Dato del ' : 'Lectura del '}
      <time dateTime={reading.fecha}>{date}</time>
    </p>
    {reading.desactualizada && reading.aviso && <p className="text-sm text-focus">{reading.aviso}</p>}
  </div>
}

function Result({ data, hidden = [] }) {
  return <div>
    <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-[auto_1fr]">
      {Object.entries(data).filter(([key, value]) => !hidden.includes(key) && value !== null && ['string', 'number'].includes(typeof value)).map(([key, value]) =>
        <div className="contents" key={key}><dt className="capitalize text-silver">{titles[key] ?? key.replaceAll('_', ' ')}</dt><dd className="whitespace-pre-wrap break-words">{Object.hasOwn(statuses, value) ? statuses[value] : value}</dd></div>)}
    </dl>
  </div>
}
