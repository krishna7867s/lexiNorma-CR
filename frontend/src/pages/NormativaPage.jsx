import { Link, useParams, useSearchParams } from 'react-router'
import { normativaCR } from '../../../shared/normativa-cr.js'

const base = '/panel/normativa'
const normalize = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const laws = [...new Map(normativaCR.map(entry => [entry.number, entry.title]))]
const words = text => normalize(text).match(/[a-z0-9]+/g) ?? []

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
  const normalized = normalize(query)
  const lawPattern = /\bley\s+(?:(?:n[.°ºo]*|numero)\s*)?(\d+)\b/u
  const articlePattern = /\b(?:articulo|art\.?)\s+(\d+)\b/u
  const requestedLaw = normalized.match(lawPattern)?.[1]
  const requestedArticle = normalized.match(articlePattern)?.[1]
  const terms = words(normalized.replace(lawPattern, ' ').replace(articlePattern, ' '))
  const entries = normativaCR.filter(entry => {
    if ((law && law !== entry.number) || (requestedLaw && requestedLaw !== entry.number) ||
        (requestedArticle && requestedArticle !== entry.article)) return false
    const index = words(
      `ley ${entry.number} artículo ${entry.article} ${entry.title} ${entry.topic} ${entry.summary}`,
    )
    return terms.every(term => index.some(word => /^\d+$/.test(term) ? word === term : word.startsWith(term)))
  })

  return <section className="work-stack" aria-labelledby="normativa-title">
    <header className="work-hero">
      <div>
        <h1 id="normativa-title" className="work-title">Normativa costarricense</h1>
        <p className="mt-2 text-silver">Buscá en los artículos incorporados a LexiNorma o consultá el catálogo oficial de SINALEVI.</p>
      </div>
      <a className="work-secondary" href="https://www.pgr.go.cr/servicios/sinalevi/" target="_blank" rel="noreferrer">
        Buscar en SINALEVI (PGR)
      </a>
    </header>
    <div className="work-card grid gap-3 md:grid-cols-2">
      <label className="grid gap-2">
        Buscar por norma, artículo o tema
        <input className="rounded-md border border-line bg-obsidiana px-3 py-2" type="search" maxLength={160}
          value={query} onChange={event => update('q', event.target.value)} placeholder="Ejemplo: Ley 8968" />
      </label>
      <label className="grid min-w-0 gap-2">Norma
        <select className="min-w-0 rounded-md border border-line bg-obsidiana px-3 py-2"
          value={law} onChange={event => update('ley', event.target.value)}>
          <option value="">Todas las normas</option>
          {laws.map(([number, title]) => <option key={number} value={number}>{number} · {title}</option>)}
        </select>
      </label>
      <p role="status" className="text-sm text-silver md:col-span-2">{entries.length
        ? `${entries.length} ${entries.length === 1 ? 'artículo encontrado' : 'artículos encontrados'}`
        : 'No encontramos coincidencias en LexiNorma. Buscá la norma en SINALEVI.'}</p>
    </div>
    {entries.length > 0 && <ul className="grid gap-3 lg:grid-cols-2">
      {entries.map(entry => <li key={entry.id} className="work-card work-stack">
        <div>
          <p className="work-kicker">Ley {entry.number} · Artículo {entry.article}</p>
          <h2 className="work-heading mt-1">{entry.title}</h2>
          <p className="mt-2 text-silver">{entry.topic}</p>
        </div>
        <Link className="work-secondary w-fit" to={`${base}/${entry.id}${suffix}`}>Abrir en Rayos X</Link>
      </li>)}
    </ul>}
  </section>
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
