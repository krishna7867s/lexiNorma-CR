import { Link } from 'react-router'

export default function PrivacyFindings({ result }) {
  const references = new Map(result.referencias.map(item => [item.id, item]))
  return <section className="work-card work-stack" aria-labelledby="privacy-title">
    <header>
      <p className="work-kicker">Revisión humana</p>
      <h3 className="work-heading" id="privacy-title">Hallazgos y acciones</h3>
    </header>
    {result.hallazgos.length === 0
      ? <p role="status">Las reglas de revisión no identificaron campos de riesgo. Verificá el formulario y su finalidad antes de usarlo.</p>
      : <ul className="work-stack">
        {result.hallazgos.map(item => <li key={item.id} className="work-inset grid gap-3 p-4">
          <header className="flex flex-wrap items-baseline justify-between gap-2">
            <h4 className="font-semibold">{item.campo}</h4>
            <span className={item.nivel === 'alto' ? 'font-semibold text-focus' : 'text-silver'}>
              Riesgo {item.nivel}
            </span>
          </header>
          <p>{item.riesgo}</p>
          <p><strong>Acción sugerida</strong> · {item.revision}</p>
          <ul className="grid gap-1 text-sm" aria-label={`Fuentes de ${item.campo}`}>
            {item.fuentes.map(id => {
              const source = references.get(id)
              return <li key={id}>
                {source.tipo === 'politica'
                  ? <Link className="text-focus underline" to={source.url}>{source.titulo}</Link>
                  : <a className="text-focus underline" href={source.url}>{source.titulo}</a>}
                <span className="text-silver"> · {source.detalle}</span>
              </li>
            })}
          </ul>
        </li>)}
      </ul>}
  </section>
}
