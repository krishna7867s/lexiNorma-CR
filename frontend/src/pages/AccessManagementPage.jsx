import { useEffect, useState } from 'react'
import { useOutletContext } from 'react-router'
import { apiRequest } from '../authApi.js'

const path = 'gestion/acceso/bloqueos'
const format = new Intl.DateTimeFormat('es-CR', {
  dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Costa_Rica',
})

export default function AccessManagementPage() {
  const { roles } = useOutletContext()
  return roles.includes('Administrador') ? <LockedAccounts /> : <p className="work-card">Acceso restringido.</p>
}

function LockedAccounts() {
  const [accounts, setAccounts] = useState(null)
  const [state, setState] = useState({})
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    apiRequest(path, { signal: controller.signal })
      .then(setAccounts)
      .catch(error => { if (!controller.signal.aborted) setState({ error: error.message }) })
    return () => controller.abort()
  }, [revision])

  async function unlock(account) {
    setState({ pending: account.id })
    try {
      await apiRequest(`${path}/${encodeURIComponent(account.id)}/desbloquear`, { method: 'POST' })
      setAccounts(items => items.filter(item => item.id !== account.id))
      setState({ message: `Acceso restablecido para ${account.nombre}.` })
    } catch (error) {
      setState({ error: error.message })
      if (error.status === 404) setRevision(value => value + 1)
    }
  }

  return <section className="work-stack">
    <header className="work-hero">
      <div>
        <p className="work-kicker">Administración</p>
        <h1 className="work-title">Bloqueos de acceso</h1>
      </div>
      <button type="button" className="work-secondary" disabled={Boolean(state.pending)} onClick={() => {
        setState({})
        setAccounts(null)
        setRevision(value => value + 1)
      }}>Actualizar lista</button>
    </header>
    {state.error && <p role="alert" className="work-card">{state.error}</p>}
    {state.message && <p role="status" className="work-card">{state.message}</p>}
    {!accounts && !state.error && <p role="status" className="work-card">Cargando bloqueos…</p>}
    {accounts?.length === 0 && <p role="status" className="work-card">No hay cuentas con bloqueos activos.</p>}
    {accounts?.length > 0 && <ul className="work-stack">
      {accounts.map(account => <li key={account.id} className="work-card flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="font-semibold">{account.nombre}</p>
          <p className="text-silver">{account.correo}</p>
          <p>Bloqueada hasta <time dateTime={account.hasta}>{format.format(new Date(account.hasta))}</time></p>
        </div>
        <button type="button" className="work-primary" disabled={Boolean(state.pending)}
          aria-label={`Desbloquear a ${account.nombre}`} onClick={() => unlock(account)}>
          {state.pending === account.id ? 'Desbloqueando…' : 'Desbloquear'}
        </button>
      </li>)}
    </ul>}
  </section>
}
