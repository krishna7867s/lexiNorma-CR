import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { normativaCR } from '../../../shared/normativa-cr.js'

const base = '/panel/normativa'
const normalize = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export default function NormativaPage() {
  const { reference } = useParams()

  return reference
    ? <NormativaCitation entry={normativaCR.find(item => item.id === reference)} />
    : <NormativaCatalog />
}

function NormativaCatalog() {
  const [query, setQuery] = useState('')
  const terms = normalize(query).match(/[a-z0-9]+/g) ?? []
  const entries = normativaCR.filter(entry => {
    const words = new Set(normalize(
      `ley ${entry.number} artículo ${entry.article} ${entry.title} ${entry.topic} ${entry.summary}`,
    ).match(/[a-z0-9]+/g))
    return terms.every(term => words.has(term))
  })

  return <section className="work-stack" aria-labelledby="normativa-title">
    <header className="work-hero">
      <div>
        <h1 id="normativa-title" className="work-title">Normativa costarricense</h1>
        <p className="mt-2 text-silver">Selección de artículos con referencia oficial de SINALEVI.</p>
      </div>
    </header>
    <label className="work-card grid gap-2">
      Buscar por norma, artículo o tema
      <input className="rounded-md border border-line bg-obsidiana px-3 py-2" type="search"
        value={query} onChange={event => setQuery(event.target.value)} placeholder="Ejemplo: Ley 8968" />
    </label>
    {entries.length ? <ul className="work-stack">
      {entries.map(entry => <li key={entry.id} className="work-card work-stack">
        <div>
          <p className="work-kicker">Ley {entry.number} · Artículo {entry.article}</p>
          <h2 className="work-heading mt-1">{entry.title}</h2>
          <p className="mt-2 text-silver">{entry.topic}</p>
        </div>
        <Link className="work-secondary w-fit" to={`${base}/${entry.id}`}>Abrir en Rayos X</Link>
      </li>)}
    </ul> : <p className="work-card" role="status">No hay coincidencias en la selección de artículos.</p>}
  </section>
}

function NormativaCitation({ entry }) {
  return <section className="work-stack">
    <header className="work-hero">
      <h1 className="work-title">Modo Rayos X</h1>
      <Link className="work-secondary" to={base}>Volver a normativa</Link>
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
    </article> : <p className="work-card" role="status">La referencia no está en la selección de artículos.</p>}
  </section>
}
