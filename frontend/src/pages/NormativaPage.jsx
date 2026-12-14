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
  const search = query.trim()
  const number = law.trim()
  const hasCriteria = Boolean(search || number)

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
        <p className="text-sm text-silver">Ficha extraída el <time dateTime={row.fecha_extraccion}>{row.fecha_extraccion}</time>. El estado corresponde a esa extracción; comprobá cambios posteriores en la fuente oficial.</p>
        <a className="work-primary w-fit" href={row.fuente_url} target="_blank" rel="noopener noreferrer">Ver norma en SINALEVI</a>
      </li>)}
    </ul>}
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
