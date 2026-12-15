import { useEffect, useState } from 'react'
import { apiRequest } from '../authApi.js'

const control = 'rounded-md border border-line bg-obsidiana px-3 py-2'
const dateFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Costa_Rica', year: 'numeric', month: '2-digit', day: '2-digit' })
const currencyFormats = {
  CRC: new Intl.NumberFormat('es-CR', { style: 'currency', currency: 'CRC', currencyDisplay: 'code' }),
  USD: new Intl.NumberFormat('es-CR', { style: 'currency', currency: 'USD', currencyDisplay: 'code' }),
}
const rateFormat = new Intl.NumberFormat('es-CR', { maximumFractionDigits: 4 })

export default function CurrencySummary() {
  const today = dateFormat.format(new Date())
  const [query, setQuery] = useState(null)
  const [state, setState] = useState({})

  useEffect(() => {
    if (!query) return
    const controller = new AbortController()
    apiRequest('agentes/conversion/resumen?' + new URLSearchParams(query), { signal: controller.signal })
      .then(report => { if (!controller.signal.aborted) setState({ report }) })
      .catch(error => { if (!controller.signal.aborted) setState({ error: error.message }) })
    return () => controller.abort()
  }, [query])

  function request(newQuery) {
    setState({ pending: true })
    setQuery(newQuery)
  }

  function search(event) {
    event.preventDefault()
    request(Object.fromEntries([...new FormData(event.currentTarget)].filter(([, value]) => value.trim())))
  }

  const { report } = state
  return <section className="work-card work-stack" aria-labelledby="currency-summary">
    <div>
      <h3 id="currency-summary" className="work-heading">Facturas confirmadas</h3>
      <p className="text-silver">Totales por expediente y moneda, con la tasa histórica aplicada a cada factura en dólares.</p>
    </div>
    <form onSubmit={search} className="flex flex-wrap items-end gap-3">
      <label className="grid gap-1">Desde
        <input type="date" name="desde" className={control} defaultValue={today.slice(0, 4) + '-01-01'} required />
      </label>
      <label className="grid gap-1">Hasta
        <input type="date" name="hasta" className={control} defaultValue={today} required />
      </label>
      <label className="grid gap-1">Código de expediente (opcional)
        <input name="expediente" className={control} maxLength={30} />
      </label>
      <button className="work-primary" disabled={state.pending}>Consultar totales</button>
    </form>
    {state.pending && <p role="status">Consultando facturas…</p>}
    {state.error && <p role="alert" className="text-focus">{state.error}</p>}
    {report?.grupos.length === 0 && <p role="status">No hay facturas confirmadas para esos filtros.</p>}
    {report?.grupos.length > 0 && <>
      <p className="text-silver">Período {report.desde} al {report.hasta}</p>
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Totales por expediente y moneda">
        <table className="currency-table">
          <caption>Totales por expediente y moneda</caption>
          <thead><tr><th scope="col">Expediente</th><th scope="col">Moneda</th><th scope="col">Facturas</th>
            <th scope="col">Total original</th><th scope="col">Total en colones</th></tr></thead>
          <tbody>{report.grupos.map(group => <tr key={group.expediente + group.moneda}>
            <th scope="row">{group.expediente}</th><td>{group.moneda}</td><td>{group.cantidad}</td>
            <td>{currencyFormats[group.moneda].format(group.total)}</td>
            <td>{group.total_crc === null ? 'Sin equivalente' : currencyFormats.CRC.format(group.total_crc)}
              {group.sin_equivalente > 0 && <small className="block text-silver">{group.sin_equivalente} sin equivalente</small>}
            </td>
          </tr>)}</tbody>
        </table>
      </div>
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Tasas registradas por factura">
        <table className="currency-table">
          <caption>Tasas registradas por factura</caption>
          <thead><tr><th scope="col">Folio</th><th scope="col">Expediente</th><th scope="col">Emisión</th>
            <th scope="col">Total original</th><th scope="col">Equivalente en colones</th>
            <th scope="col">Tasa, fecha y fuente</th></tr></thead>
          <tbody>{report.facturas.map(invoice => <tr key={invoice.id}>
            <th scope="row">{invoice.id}</th><td>{invoice.expediente}</td><td>{invoice.fecha}</td>
            <td>{currencyFormats[invoice.moneda].format(invoice.total)}</td>
            <td>{invoice.total_crc === null ? 'Sin equivalente' : currencyFormats.CRC.format(invoice.total_crc)}</td>
            <td>{invoice.moneda === 'CRC' ? 'Factura en colones' : invoice.tasa === null ? 'Sin tasa registrada' : <>
              {rateFormat.format(invoice.tasa)} CRC/USD
              <small className="block text-silver">{invoice.fecha_tasa ?? 'Sin fecha registrada'}
                {invoice.fuente_tipo_cambio ? ' · ' + invoice.fuente_tipo_cambio : ''}</small>
            </>}</td>
          </tr>)}</tbody>
        </table>
      </div>
      {(query.despues || report.siguiente) && <div className="flex flex-wrap gap-3">
        {query.despues && <button type="button" className="work-secondary" onClick={() => {
          const { despues, ...first } = query
          request(first)
        }}>Primera página</button>}
        {report.siguiente && <button type="button" className="work-secondary"
          onClick={() => request({ ...query, despues: report.siguiente })}>Siguiente página</button>}
      </div>}
    </>}
  </section>
}
