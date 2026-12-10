import { useState } from 'react'
import { apiRequest } from '../authApi.js'

export const reportIndicators = [
  ['facturas_confirmadas', 'Facturas confirmadas'],
  ['total_confirmado_crc', 'Total confirmado en colones'],
  ['tickets_recibidos', 'Consultas recibidas'],
  ['tickets_respondidos', 'Consultas respondidas'],
]

const colones = new Intl.NumberFormat('es-CR', { style: 'currency', currency: 'CRC', currencyDisplay: 'code' })
const numbers = new Intl.NumberFormat('es-CR')
const display = indicator => (indicator.unidad === 'CRC' ? colones : numbers).format(indicator.valor)

function downloadIndicators(report) {
  const rows = [
    ['Desde', 'Hasta', 'Alcance', 'Indicador', 'Valor', 'Unidad', 'Criterio'],
    ...report.indicadores.map(indicator => [
      report.desde, report.hasta, report.alcance, indicator.etiqueta, indicator.valor, indicator.unidad, indicator.criterio,
    ]),
  ]
  const csv = rows.map(row => row.map(value => `"${String(value).replaceAll('"', '""')}"`).join(',')).join('\r\n')
  const url = URL.createObjectURL(new Blob(['\uFEFF', csv, '\r\n'], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `lexinorma-indicadores-${report.desde}-a-${report.hasta}.csv`
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export default function ReportResult({ report }) {
  return <section className="work-card work-stack" aria-labelledby="report-result-title">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h3 className="work-heading" id="report-result-title">Reporte del período</h3>
        <p className="text-silver">{report.desde} al {report.hasta} · {report.alcance}</p>
      </div>
      <button type="button" className="work-secondary" onClick={() => downloadIndicators(report)}>Descargar indicadores CSV</button>
    </header>
    <ul className="grid gap-2">
      {report.observaciones.map(item => <li key={item.indicador}>
        {item.texto}{' '}
        <a className="text-focus underline" href={`#indicador-${item.indicador}`}>Ver indicador<span className="sr-only"> {item.indicador.replaceAll('_', ' ')}</span></a>
      </li>)}
    </ul>
    <div className="grid gap-3 md:grid-cols-2">
      {report.indicadores.map(indicator => <Indicator key={indicator.id} indicator={indicator} desde={report.desde} hasta={report.hasta} />)}
    </div>
  </section>
}

function Indicator({ indicator, desde, hasta }) {
  const [state, setState] = useState({})

  async function verify() {
    setState({ pending: true })
    try {
      const response = await apiRequest(`agentes/reportes/indicadores/${encodeURIComponent(indicator.id)}?${new URLSearchParams({ desde, hasta })}`)
      setState({ value: response.indicador })
    } catch (error) {
      setState({ error: error.message })
    }
  }

  return <article className="work-inset grid content-start gap-2 p-4" id={`indicador-${indicator.id}`} tabIndex={-1}>
    <h4 className="font-semibold">{indicator.etiqueta}</h4>
    <p className="font-editorial text-3xl">{display(indicator)}</p>
    <p className="text-sm text-silver">{indicator.criterio}</p>
    <button type="button" className="work-secondary w-fit" onClick={verify} disabled={state.pending}>
      {state.pending ? 'Recalculando…' : 'Recalcular indicador'}
      <span className="sr-only"> {indicator.etiqueta}</span>
    </button>
    {state.error && <p role="alert" className="text-focus">{state.error}</p>}
    {state.value && <p role="status">{state.value.valor === indicator.valor
      ? `La consulta confirma ${display(state.value)}.`
      : `La consulta actual devuelve ${display(state.value)}. El reporte original conserva el valor de cuando se generó.`}
    </p>}
  </article>
}
