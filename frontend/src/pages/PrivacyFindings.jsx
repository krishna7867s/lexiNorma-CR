import { useEffect, useState } from 'react'
import { Link } from 'react-router'

function useReviewReport(findings, references, reviewed) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    const sections = findings.map(item => [
      `## ${item.campo} · Riesgo ${item.nivel}`,
      `Estado de revisión: ${reviewed.has(item.id) ? 'Revisado' : 'Pendiente'}`,
      item.riesgo,
      `Acción sugerida: ${item.revision}`,
      ...item.fuentes.map(id => {
        const source = references.find(reference => reference.id === id)
        return source && `- ${source.titulo} · ${source.detalle}${source.tipo === 'ley' ? ` (${source.url})` : ''}`
      }).filter(Boolean),
    ].join('\n\n'))
    const report = ['# LexiNorma CR · Revisión de formulario',
      'Lista de trabajo para revisión humana. Las marcas reflejan el avance de esta revisión.',
      ...sections,
    ].join('\n\n')
    const nextUrl = URL.createObjectURL(new Blob([report], { type: 'text/markdown;charset=utf-8' }))
    setUrl(nextUrl)
    return () => URL.revokeObjectURL(nextUrl)
  }, [findings, references, reviewed])
  return url
}

export default function PrivacyFindings({ result }) {
  const [reviewed, setReviewed] = useState(() => new Set())
  const reportUrl = useReviewReport(result.hallazgos, result.referencias, reviewed)
  const references = new Map(result.referencias.map(item => [item.id, item]))
  const findings = [...result.hallazgos].sort((a, b) => Number(b.nivel === 'alto') - Number(a.nivel === 'alto'))
  const high = findings.filter(item => item.nivel === 'alto').length
  return <section className="work-card work-stack" aria-labelledby="privacy-title">
    <header>
      <p className="work-kicker">Revisión humana</p>
      <h3 className="work-heading" id="privacy-title">Hallazgos y acciones</h3>
    </header>
    {result.hallazgos.length === 0
      ? <p role="status">Las reglas de revisión no identificaron campos de riesgo. Verificá el formulario y su finalidad antes de usarlo.</p>
      : <>
        <div className="work-inset flex flex-wrap items-center justify-between gap-3 p-4">
          <dl className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            <div><dt className="text-silver">Riesgos altos</dt><dd className="font-semibold text-focus">{high}</dd></div>
            <div><dt className="text-silver">Pendientes de revisar</dt>
              <dd className="font-semibold" role="status">{findings.length - reviewed.size} de {findings.length}</dd></div>
          </dl>
          {reportUrl && <a className="work-secondary" href={reportUrl} download="lexinorma-revision-privacidad.md">Descargar revisión</a>}
        </div>
        <ul className="work-stack">
        {findings.map(item => <li key={item.id} className="work-inset grid gap-3 p-4">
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
              if (!source) return null
              return <li key={id}>
                {source.tipo === 'politica'
                  ? <Link className="text-focus underline" to={source.url}>{source.titulo}</Link>
                  : <a className="text-focus underline" href={source.url}>{source.titulo}</a>}
                <span className="text-silver"> · {source.detalle}</span>
              </li>
            })}
          </ul>
          <label className="flex w-fit items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={reviewed.has(item.id)} onChange={event => {
              const checked = event.target.checked
              setReviewed(previous => {
                const updated = new Set(previous)
                if (checked) updated.add(item.id)
                else updated.delete(item.id)
                return updated
              })
            }} />
            Marcar {item.campo.toLowerCase()} como revisado
          </label>
        </li>)}
        </ul>
      </>}
  </section>
}
