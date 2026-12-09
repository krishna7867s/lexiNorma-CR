import { useState } from 'react'
import { apiRequest } from '../authApi.js'

const control = 'rounded-md border border-line bg-obsidiana px-3 py-2'
const statuses = {
  vigente: 'Publicada',
  historico: 'Histórica',
  sustituida: 'Sustituida',
  derogada: 'Derogada',
  retirada: 'Retirada',
  borrador: 'Borrador',
}

export default function ContractValidity({ history, path, onChange, disabled }) {
  const [selection, setSelection] = useState(null)
  const [action, setAction] = useState('retirar')
  const [status, setStatus] = useState({})
  const version = history?.find(item => item.id === selection && item.status !== 'retirada')

  async function submit(event) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    setStatus({ pending: true })
    try {
      await apiRequest(`${path}/${version.id}/vigencia`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accion: action, fecha: fields.get('fecha'), confirmar: fields.has('confirmar') }),
      })
      setStatus({ message: 'Cambio de vigencia guardado.' })
      setSelection(null)
      onChange()
    } catch (error) {
      setStatus({ error: error.message })
    }
  }

  if (!history?.length) return null
  return <section className="work-stack border-t border-line pt-4" aria-labelledby="contract-history">
    <h3 id="contract-history" className="work-heading">Historial de vigencia</h3>
    {status.error && <p role="alert" className="text-focus">{status.error}</p>}
    {status.message && <p role="status">{status.message}</p>}
    <ul className="grid gap-3">
      {history.map(item => <li key={item.id} className="work-inset flex flex-wrap items-center justify-between gap-3 p-3">
        <div>
          <p className="font-semibold">{item.title} · Versión {item.version} · {statuses[item.status]}</p>
          <p className="text-silver">{item.validFrom} · {item.validUntil ?? 'Sin fecha de fin registrada'}</p>
          {item.validityAlert && <p className="text-focus">Revisar {item.validityAlert === 'solape'
            ? 'el solape con una vigencia anterior.' : 'el hueco antes del inicio de esta versión.'}</p>}
        </div>
        {item.status !== 'retirada' && <button type="button" className="work-secondary"
          disabled={disabled || status.pending} onClick={() => {
            setSelection(item.id)
            setAction(item.indexStatus === 'indexado' && item.status !== 'borrador' ? 'derogar' : 'retirar')
            setStatus({})
          }}>Cambiar vigencia<span className="sr-only"> de la versión {item.version} de {item.title}</span></button>}
      </li>)}
    </ul>
    {version && <form key={version.id} className="work-inset grid gap-3 p-4" onSubmit={submit}>
      <p className="font-semibold">{version.title} · Versión {version.version}</p>
      <label className="grid gap-1">Acción
        <select className={control} value={action} onChange={event => setAction(event.target.value)}>
          {version.indexStatus === 'indexado' && version.status !== 'borrador' && <option value="derogar">Derogar desde una fecha</option>}
          <option value="retirar">Retirar de todas las consultas</option>
        </select>
      </label>
      {action === 'derogar' && <label className="grid gap-1">Primer día sin vigencia
        <input className={control} type="date" name="fecha" required />
      </label>}
      <label key={action} className="flex items-start gap-2">
        <input type="checkbox" name="confirmar" required />
        {action === 'retirar' ? 'Confirmo el retiro, incluidas las consultas históricas.'
          : 'Confirmo el cierre de la vigencia a partir de esa fecha.'}
      </label>
      <div className="flex flex-wrap gap-3">
        <button type="submit" className="work-primary" disabled={disabled || status.pending}>Guardar cambio</button>
        <button type="button" className="work-secondary" disabled={status.pending} onClick={() => setSelection(null)}>Cancelar</button>
      </div>
    </form>}
  </section>
}
