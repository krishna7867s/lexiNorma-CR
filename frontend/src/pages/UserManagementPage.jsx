import { useEffect, useState } from 'react'
import { useOutletContext } from 'react-router'
import { apiRequest } from '../authApi.js'

const endpoint = 'gestion/usuarios'
const control = 'w-full rounded-md border border-line bg-obsidiana px-3 py-2'
const initialFilters = { buscar: '', estado: '', desde: '' }
const roles = ['Administrador', 'Auditor', 'Cliente', 'Colaborador']
const statuses = { activo: 'Activa', inactivo: 'Inactiva', suspendido: 'Suspendida' }

export default function UserManagementPage() {
  const profile = useOutletContext()
  return profile.roles.includes('Administrador')
    ? <ManagedUsers />
    : <p className="work-card" role="alert">Acceso restringido.</p>
}

function ManagedUsers() {
  const [filters, setFilters] = useState(initialFilters)
  const [page, setPage] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    apiRequest(`${endpoint}?${new URLSearchParams(filters)}`, { signal: controller.signal })
      .then(setPage)
      .catch(error => { if (!controller.signal.aborted) setError(error.message) })
    return () => controller.abort()
  }, [filters])

  function showPage(next) {
    setPage(null)
    setError('')
    setMessage('')
    setConfirm(null)
    setFilters(next)
  }

  function search(event) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    showPage({ buscar: data.get('buscar'), estado: data.get('estado'), desde: '' })
  }

  async function update(user, operation, role) {
    setPending(true)
    setError('')
    setMessage('')
    try {
      const updated = await apiRequest(`${endpoint}/${user.id}/${operation}`, {
        method: 'POST',
        ...(role && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rol: role }) }),
      })
      setPage(current => ({
        ...current,
        usuarios: current.usuarios.map(item => item.id === user.id ? { ...item, ...updated } : item)
          .filter(item => !filters.estado || item.estado === filters.estado),
      }))
      setMessage(`Cambios guardados para ${user.nombre}.`)
      setConfirm(null)
    } catch (error) {
      setError(error.message)
    } finally {
      setPending(false)
    }
  }

  return <section className="work-stack">
    <header className="work-hero"><div>
      <p className="work-kicker">Administración</p>
      <h1 className="work-title">Usuarios y roles</h1>
    </div></header>
    <form className="work-card flex flex-wrap items-end gap-4" onSubmit={search}>
      <label className="flex min-w-0 flex-1 flex-col gap-2">
        Nombre o correo
        <input className={control} name="buscar" type="search" maxLength={254} />
      </label>
      <label className="flex flex-col gap-2">
        Estado
        <select className={control} name="estado">
          <option value="">Todos</option>
          {Object.entries(statuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
      <button type="submit" className="work-primary" disabled={pending}>Buscar</button>
    </form>
    {error && <p role="alert" className="work-card">{error}</p>}
    {message && <p role="status" className="work-card">{message}</p>}
    {!page && !error && <p role="status" className="work-card">Cargando usuarios…</p>}
    {page?.usuarios.length === 0 && <p className="work-card">No se encontraron cuentas.</p>}
    {page?.usuarios.length > 0 && <ul className="work-stack">
      {page.usuarios.map(user => <UserRow key={user.id} user={user} ownAccount={user.id === page.cuentaActual}
        pending={pending} confirming={confirm === user.id} setConfirm={setConfirm} update={update} />)}
    </ul>}
    {page && (filters.desde || page.siguiente) && <div className="flex flex-wrap gap-3">
      {filters.desde && <button type="button" className="work-secondary" disabled={pending}
        onClick={() => showPage({ ...filters, desde: '' })}>Primera página</button>}
      {page.siguiente && <button type="button" className="work-secondary" disabled={pending}
        onClick={() => showPage({ ...filters, desde: page.siguiente })}>Siguiente página</button>}
    </div>}
  </section>
}

function UserRow({ user, ownAccount, pending, confirming, setConfirm, update }) {
  const [role, setRole] = useState('Cliente')
  const assigned = user.roles.includes(role)
  return <li className="work-card flex flex-wrap items-center justify-between gap-4">
    <div className="min-w-0 break-words">
      <p className="font-semibold">{user.nombre}</p>
      {user.correo && <p className="text-silver">{user.correo}</p>}
      <p>{statuses[user.estado]} · {user.roles.join(', ') || 'Sin roles asignados'}</p>
    </div>
    <div className="flex flex-wrap items-end gap-3">
      <label className="flex flex-col gap-2">
        Rol<span className="sr-only"> de {user.nombre}</span>
        <select className={control} value={role} disabled={pending} onChange={event => setRole(event.target.value)}>
          {roles.map(option => <option key={option}>{option}</option>)}
        </select>
      </label>
      <button type="button" className="work-secondary" disabled={pending || (ownAccount && assigned && role === 'Administrador')}
        onClick={() => update(user, assigned ? 'retirar' : 'asignar', role)}>
        {assigned ? 'Quitar rol' : 'Asignar rol'}<span className="sr-only"> a {user.nombre}</span>
      </button>
      {!ownAccount && user.estado !== 'inactivo' && !confirming &&
        <button type="button" className="work-secondary" disabled={pending} onClick={() => setConfirm(user.id)}>
          Desactivar<span className="sr-only"> a {user.nombre}</span>
        </button>}
    </div>
    {confirming && <div className="w-full">
      <p className="mb-2">Al desactivar esta cuenta, se cerrarán sus sesiones.</p>
      <div className="flex flex-wrap gap-3">
        <button type="button" className="work-primary" disabled={pending}
          onClick={() => update(user, 'desactivar')}>Confirmar desactivación</button>
        <button type="button" className="work-secondary" disabled={pending} onClick={() => setConfirm(null)}>Cancelar</button>
      </div>
    </div>}
  </li>
}
