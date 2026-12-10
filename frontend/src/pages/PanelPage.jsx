import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useMatch, useNavigate } from 'react-router'
import { apiRequest, authRequest } from '../authApi.js'
import { ThemeControl } from '../theme.jsx'
import './workspace.css'

const rateFormat = new Intl.NumberFormat('es-CR', { minimumFractionDigits: 2, maximumFractionDigits: 4 })

// Lee la última lectura guardada del BCCR con la API existente. La fuente indica si la lectura es simulada.
function ExchangeRateStatus() {
  const [state, setState] = useState({ status: 'loading' })

  useEffect(() => {
    const controller = new AbortController()
    apiRequest('integraciones/bccr', { signal: controller.signal })
      .then(rate => { if (!controller.signal.aborted) setState({ status: 'ok', rate }) })
      .catch(error => {
        if (controller.signal.aborted) return
        const status = error.status === 403 ? 'forbidden' : error.status === 503 ? 'empty' : 'error'
        setState({ status })
      })
    return () => controller.abort()
  }, [])

  return <aside className="work-exchange" aria-labelledby="exchange-title">
    <p id="exchange-title" className="work-exchange-title">Tipo de cambio BCCR</p>
    {state.status === 'loading' && <p role="status">Cargando…</p>}
    {state.status === 'forbidden' && <p role="status">No disponible para tu cuenta.</p>}
    {state.status === 'empty' && <p role="status">No hay una lectura registrada.</p>}
    {state.status === 'error' && <p role="status">No se pudo cargar el tipo de cambio.</p>}
    {state.status === 'ok' && <ExchangeRateValues rate={state.rate} />}
  </aside>
}

function ExchangeRateValues({ rate }) {
  const simulated = /simulad/i.test(rate.fuente ?? '')
  return <>
    <dl className="work-exchange-values">
      <div><dt>Compra</dt><dd>₡{rateFormat.format(Number(rate.compra))}</dd></div>
      <div><dt>Venta</dt><dd>₡{rateFormat.format(Number(rate.venta))}</dd></div>
      <div><dt>Fecha</dt><dd>{rate.fecha}</dd></div>
      <div><dt>Fuente</dt><dd>{rate.fuente}</dd></div>
    </dl>
    {simulated && <p className="work-exchange-badge" role="note">Lectura simulada: no es un dato oficial del BCCR.</p>}
  </>
}

export default function PanelPage() {
  const navigate = useNavigate()
  const caseRoute = useMatch('/panel/expedientes/:code/*')
  const legalRoute = useMatch('/panel/expedientes/:code/juridico/*')
  const [profile, setProfile] = useState(null)
  const [message, setMessage] = useState('Verificando sesión…')
  const [pending, setPending] = useState(false)
  const canConsult = profile?.roles.some(role => ['Cliente', 'Colaborador', 'Administrador'].includes(role))
  const isClient = profile?.roles.includes('Cliente')

  useEffect(() => {
    const controller = new AbortController()

    async function verify() {
      try {
        const account = await authRequest('session', { signal: controller.signal })
        setProfile(account)
        setMessage('')
      } catch (error) {
        if (controller.signal.aborted) return
        setProfile(null)
        if (error.status === 401) navigate('/login', { replace: true })
        else setMessage('No se pudo verificar la sesión. Recargá la página para reintentar.')
      }
    }

    verify()
    const timer = setInterval(verify, 15000)
    window.addEventListener('focus', verify)
    return () => {
      controller.abort()
      clearInterval(timer)
      window.removeEventListener('focus', verify)
    }
  }, [navigate])

  async function logout() {
    setPending(true)
    setMessage('')
    try {
      await authRequest('logout', { method: 'POST' })
      navigate('/login', { replace: true })
    } catch {
      setMessage('No se pudo cerrar la sesión. Intentá de nuevo.')
      setPending(false)
    }
  }

  return (
    <div className={isClient ? 'work-layout work-layout-client' : 'work-layout'}>
      <header className="work-topbar">
        <Link className="editorial-brand work-brand" to="/" aria-label="Ir a la portada pública">LexiNorma <em>CR</em></Link>
        <div className="work-context">
          <span>{legalRoute ? 'Consola jurídica' : profile?.roles.includes('Cliente') ? 'Portal del cliente' : 'Panel de trabajo'}</span>
          {caseRoute && isClient && <span className="work-case-chip">Expediente activo · <strong>{caseRoute.params.code}</strong></span>}
        </div>
        <div className="work-controls">
          <ThemeControl />
          {profile && <div className="work-account">
            <div><strong>{profile.name}</strong><span>{profile.roles.join(', ')}</span></div>
            <button type="button" disabled={pending} onClick={logout} className="work-secondary">
              {pending ? 'Cerrando…' : 'Cerrar sesión'}
            </button>
          </div>}
        </div>
      </header>
      {profile && <nav className="work-navigation" aria-label="Navegación del panel">
        <div className="work-nav-group">
          <p className="work-nav-heading">Espacio de trabajo</p>
          {isClient && <NavLink to="/panel" end
            className={({ isActive }) => isActive || (caseRoute && !legalRoute) ? 'work-active' : ''}><span className="client-nav-icon" aria-hidden="true">▤</span>Expedientes</NavLink>}
          {caseRoute && canConsult && <NavLink to={`/panel/expedientes/${encodeURIComponent(caseRoute.params.code)}/juridico`}
            className={({ isActive }) => isActive ? 'work-active' : ''}>{isClient && <span className="client-nav-icon" aria-hidden="true">§</span>}Consulta jurídica</NavLink>}
          <NavLink to="/panel/agentes" className={({ isActive }) => isActive ? 'work-active' : ''}>{isClient && <span className="client-nav-icon" aria-hidden="true">◎</span>}Agentes</NavLink>
          {profile.roles.some(role => ['Administrador', 'Colaborador'].includes(role)) && <NavLink to="/panel/gestion/expedientes"
            className={({ isActive }) => isActive ? 'work-active' : ''}>Gestionar expedientes</NavLink>}
          {profile.roles.includes('Administrador') && <NavLink to="/panel/gestion/acceso"
            className={({ isActive }) => isActive ? 'work-active' : ''}>Bloqueos de acceso</NavLink>}
          {profile.roles.includes('Administrador') && <NavLink to="/panel/gestion/usuarios"
            className={({ isActive }) => isActive ? 'work-active' : ''}>Usuarios y roles</NavLink>}
          <NavLink to="/panel/normativa" className={({ isActive }) => isActive ? 'work-active' : ''}>{isClient && <span className="client-nav-icon" aria-hidden="true">¶</span>}Normativa</NavLink>
        </div>
        <div className="work-nav-group">
          <p className="work-nav-heading">Cuenta</p>
          <NavLink to="/panel/perfil" className={({ isActive }) => isActive ? 'work-active' : ''}>{isClient && <span className="client-nav-icon" aria-hidden="true">◉</span>}Mi perfil</NavLink>
        </div>
        {isClient && <ExchangeRateStatus />}
      </nav>}
      <main className="work-main">
        {message && <p role="status" className="work-card">{message}</p>}
        {profile && <div className="work-outlet">
          <Outlet context={profile} />
        </div>}
      </main>
    </div>
  )
}
