import { useEffect, useState } from 'react'
import { Link, useOutletContext } from 'react-router'
import { apiRequest } from '../authApi.js'

const endpoint = 'gestion/usuarios'
const control = 'w-full rounded-md border border-line bg-obsidiana px-3 py-2'
const initialFilters = { buscar: '', estado: '', desde: '' }
const roles = ['Administrador', 'Auditor', 'Cliente', 'Colaborador']
const statuses = { pendiente: 'Pendiente de revisión', activo: 'Activa', inactivo: 'Inactiva', suspendido: 'Suspendida', rechazado: 'Solicitud rechazada' }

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
  const [createdMessage, setCreatedMessage] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    apiRequest(`${endpoint}?${new URLSearchParams(filters)}`, { signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) setPage(result) })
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

  async function createUser(event) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = new FormData(form)
    setPending(true)
    setError('')
    setCreatedMessage('')
    try {
      const created = await apiRequest(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nombre_completo: fields.get('nombre_completo'), correo: fields.get('correo'),
          password: fields.get('password'), rol: fields.get('rol') }),
      })
      form.reset()
      setCreatedMessage(`Cuenta creada para ${created.nombre} con el rol ${created.roles.join(', ')}. Compartí la contraseña inicial por un canal seguro.`)
      showPage(initialFilters)
    } catch (requestError) {
      setError(requestError.message)
    } finally { setPending(false) }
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
      setMessage(operation === 'aprobar' ? `Solicitud de ${user.nombre} aprobada. Se asignó el rol Cliente.`
        : operation === 'rechazar' ? `Solicitud de ${user.nombre} rechazada.` : `Cambios guardados para ${user.nombre}.`)
      setConfirm(null)
    } catch (error) {
      setError(error.message)
    } finally {
      setPending(false)
    }
  }

  const visibleUsers = page?.usuarios ?? []
  const active = visibleUsers.filter(user => user.estado === 'activo').length
  const awaitingReview = visibleUsers.filter(user => user.estado === 'pendiente').length

  return <section className="work-stack governance-users">
    <header className="work-hero"><div>
      <p className="work-kicker">Administración</p>
      <h1 className="work-title">Usuarios y roles</h1>
      <p className="mt-2 text-silver">Revisá solicitudes de acceso, aprobá Clientes y gestioná los roles de las cuentas.</p>
    </div><Link className="work-secondary" to="/panel/gestion/acceso">Revisar bloqueos <span aria-hidden="true">→</span></Link></header>
    {page && <dl className="governance-metrics" aria-label="Resumen de la página de usuarios">
      <div className="work-card"><dt>Cuentas en esta página</dt><dd>{visibleUsers.length}</dd></div>
      <div className="work-card"><dt>Activas</dt><dd>{active}</dd></div>
      <div className="work-card"><dt>Pendientes de revisión</dt><dd>{awaitingReview}</dd></div>
    </dl>}
    <section className="work-card work-stack" aria-labelledby="create-account-title">
      <div><p className="work-kicker">Alta administrativa</p><h2 id="create-account-title" className="work-heading">Crear una cuenta autorizada</h2>
        <p className="text-silver">Para personal del despacho. Los Clientes pueden solicitar acceso desde la pantalla de ingreso y esperan aprobación aquí.</p></div>
      <form className="grid gap-4 md:grid-cols-2" onSubmit={createUser} aria-busy={pending}>
        <label className="flex flex-col gap-2">Nombre completo<input className={control} name="nombre_completo" autoComplete="name" maxLength={160} required /></label>
        <label className="flex flex-col gap-2">Correo electrónico<input className={control} name="correo" type="email" autoComplete="email" maxLength={254} required /></label>
        <label className="flex flex-col gap-2">Contraseña inicial<input className={control} name="password" type="password" autoComplete="new-password" minLength={12} maxLength={72} required /><span className="text-xs text-silver">Mínimo 12 caracteres.</span></label>
        <label className="flex flex-col gap-2">Rol inicial<select className={control} name="rol" defaultValue="Cliente">{roles.map(role => <option key={role}>{role}</option>)}</select></label>
        <div className="md:col-span-2"><button type="submit" className="work-primary" disabled={pending}>{pending ? 'Creando cuenta…' : 'Crear cuenta'}</button></div>
      </form>
      {createdMessage && <p className="work-inset p-3" role="status">{createdMessage}</p>}
    </section>
    <div className="governance-columns">
    <section aria-labelledby="user-matrix" className="work-card work-stack">
    <h2 id="user-matrix" className="work-heading">Padrón de usuarios</h2>
    <form className="flex flex-wrap items-end gap-3" onSubmit={search}>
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
    {visibleUsers.length > 0 && <>
      <div className="governance-row governance-row-heading" aria-hidden="true">
        <span>Cuenta</span><span>Roles y estado</span><span>Gestión</span>
      </div>
      <ul className="governance-list">
      {visibleUsers.map(user => <UserRow key={user.id} user={user} ownAccount={user.id === page.cuentaActual}
        pending={pending} confirming={confirm === user.id} setConfirm={setConfirm} update={update} />)}
      </ul>
    </>}
    {page && (filters.desde || page.siguiente) && <div className="flex flex-wrap gap-3">
      {filters.desde && <button type="button" className="work-secondary" disabled={pending}
        onClick={() => showPage({ ...filters, desde: '' })}>Primera página</button>}
      {page.siguiente && <button type="button" className="work-secondary" disabled={pending}
        onClick={() => showPage({ ...filters, desde: page.siguiente })}>Siguiente página</button>}
    </div>}
    </section>
    <aside className="work-card work-stack" aria-labelledby="governance-links">
      <h2 id="governance-links" className="work-heading">Supervisión</h2>
      <Link className="work-inset governance-link" to="/panel/gestion/expedientes">
        <span><strong>Asignaciones de expedientes</strong><small>Revisá el equipo autorizado para atender cada caso.</small></span>
        <span aria-hidden="true">→</span>
      </Link>
      <Link className="work-inset governance-link" to="/panel/agentes">
        <span><strong>Centro de agentes</strong><small>Accedé a las herramientas y a su bitácora de ejecución.</small></span>
        <span aria-hidden="true">→</span>
      </Link>
    </aside>
    </div>
  </section>
}

function UserRow({ user, ownAccount, pending, confirming, setConfirm, update }) {
  const [role, setRole] = useState('Cliente')
  const assigned = user.roles.includes(role)
  return <li className="governance-row">
    <div className="min-w-0 break-words">
      <p className="font-semibold">{user.nombre}</p>
      {user.correo && <p className="text-silver">{user.correo}</p>}
      {ownAccount && <span className="text-sm text-silver">Tu cuenta</span>}
    </div>
    <div className="grid gap-2">
      <p className="governance-badge" data-status={user.estado}>{statuses[user.estado]}</p>
      <p className="text-sm text-silver">{user.roles.join(', ') || 'Sin roles asignados'}</p>
    </div>
    <div className="flex flex-wrap items-end gap-2">
      {user.estado !== 'pendiente' && user.estado !== 'rechazado' && <>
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
      </>}
      {user.estado === 'pendiente' && !confirming && <>
        <button type="button" className="work-primary" disabled={pending} onClick={() => setConfirm(user.id)}>Revisar solicitud<span className="sr-only"> de {user.nombre}</span></button>
      </>}
      {user.estado !== 'pendiente' && !ownAccount && user.estado !== 'inactivo' && !confirming &&
        <button type="button" className="work-secondary" disabled={pending} onClick={() => setConfirm(user.id)}>
          Desactivar<span className="sr-only"> a {user.nombre}</span>
        </button>}
    </div>
    {confirming && <div className="work-inset governance-confirm p-3">
      <p className="mb-2">{user.estado === 'pendiente' ? `¿Aprobás la solicitud de ${user.nombre}? Se habilitará como Cliente y solo verá recursos autorizados a su cuenta.` : 'Al desactivar esta cuenta, se cerrarán sus sesiones.'}</p>
      <div className="flex flex-wrap gap-3">
        {user.estado === 'pendiente' ? <>
          <button type="button" className="work-primary" disabled={pending} onClick={() => update(user, 'aprobar')}>Aprobar como Cliente</button>
          <button type="button" className="work-secondary" disabled={pending} onClick={() => update(user, 'rechazar')}>Rechazar solicitud</button>
        </> : <button type="button" className="work-primary" disabled={pending}
          onClick={() => update(user, 'desactivar')}>Confirmar desactivación</button>}
        <button type="button" className="work-secondary" disabled={pending} onClick={() => setConfirm(null)}>Cancelar</button>
      </div>
    </div>}
  </li>
}
