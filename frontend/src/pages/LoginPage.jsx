import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { authRequest } from '../authApi.js'
import logo from '../assets/lexinorma-cr.png'

import './login.css'

export default function LoginPage() {
  const [showPassword, setShowPassword] = useState(false)
  const [message, setMessage] = useState('')
  const [roles, setRoles] = useState([])

  const [pending, setPending] = useState(false)
  const navigate = useNavigate()

  async function handleSubmit(event) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = new FormData(form)
    setPending(true)
    setMessage('')

    try {
      const result = await authRequest('login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: fields.get('email'), password: fields.get('password'),
          ...(roles.length ? { rol: fields.get('rol') } : {}) }),
      })
      if (result?.roles?.length) {
        setRoles(result.roles)
        return
      }
      navigate('/panel', { replace: true })
    } catch (error) {
      form.elements.password.value = ''
      setShowPassword(false)
      setMessage(error.status ? error.message : 'No se pudo conectar con el servicio de acceso.')
    } finally {
      setPending(false)
    }
  }

  return (
    <main className="login-page">
      <header className="login-masthead">
        <img src={logo} width="1200" height="495" alt="LexiNorma CR" />
        <div className="login-masthead-copy">
          <p className="login-kicker">Portal privado</p>
          <p className="font-editorial">Acceso a LexiNorma CR</p>
        </div>
      </header>

      <nav className="login-navigation" aria-label="Secciones de acceso">
        <Link to="/">Inicio</Link>
        <a className="login-primary" href="#acceso">Iniciar sesión <span aria-hidden="true">→</span></a>
        <a href="#acceso-por-rol">Acceso por rol</a>
        <a href="#ayuda-acceso">Ayuda de acceso</a>
      </nav>

      <div className="login-grid">
        <section id="acceso" tabIndex={-1} className="login-card login-form-card" aria-labelledby="login-title">
          <header>
            <p className="login-kicker">Autenticación</p>
            <h1 id="login-title">Iniciá sesión</h1>
            <p id="login-notice">Usá el correo y la contraseña de tu cuenta.</p>
          </header>

          <form className="login-form" aria-describedby="login-notice" aria-busy={pending} onSubmit={handleSubmit}>
            <div className="login-field">
              <label htmlFor="email">Correo electrónico</label>
              <input id="email" name="email" type="email" placeholder="nombre@organizacion.cr"
                autoComplete="username" onChange={() => setRoles([])} required />
            </div>
            <div className="login-field">
              <label htmlFor="password">Contraseña</label>
              <div className="login-password">
                <input id="password" name="password"
                  type={showPassword ? 'text' : 'password'} autoComplete="current-password" required />
                <button type="button" aria-controls="password"
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  onClick={() => setShowPassword(visible => !visible)}>
                  {showPassword ? 'Ocultar' : 'Mostrar'}
                </button>
              </div>
            </div>
            {roles.length > 0 && <div className="login-field">
              <label htmlFor="login-role">Rol activo</label>
              <select id="login-role" name="rol" autoFocus required className="min-h-12 rounded-md border border-line bg-obsidiana px-3">
                <option value="">Elegí un rol para ingresar</option>
                {roles.map(role => <option key={role}>{role}</option>)}
              </select>
            </div>}
            <button className="login-submit" type="submit" disabled={pending}>
              {pending ? 'Ingresando…' : 'Ingresar al panel'} <span aria-hidden="true">→</span>
            </button>
            {message && <p className="login-error" role="alert">{message}</p>}
            <div className="flex flex-wrap justify-between gap-2 text-sm text-silver">
              <Link className="text-focus underline" to="/registro">Crear cuenta</Link>
              <Link className="text-focus underline" to="/recuperar">¿Olvidaste tu contraseña?</Link>
            </div>
          </form>
        </section>

        <aside className="login-sidebar" aria-label="Información de acceso">
          <section id="acceso-por-rol" tabIndex={-1} className="login-card login-access" aria-labelledby="login-access-title">
            <p className="login-kicker">Acceso por rol</p>
            <h2 id="login-access-title">Tu espacio de trabajo</h2>
            <p>Al ingresar, tu cuenta determina qué expedientes y herramientas podés consultar.</p>
            <dl>
              <div><dt>Cliente</dt><dd>Expedientes, documentos y consultas</dd></div>
              <div><dt>Personal autorizado</dt><dd>Herramientas de operación y auditoría según tu rol</dd></div>
            </dl>
          </section>
          <section id="ayuda-acceso" tabIndex={-1} className="login-card" aria-labelledby="login-help-title">
            <h2 id="login-help-title">¿Tenés problemas para ingresar?</h2>
            <p>Revisá que el correo sea el asociado a tu cuenta. Usá <strong>Mostrar</strong> para verificar la contraseña antes de enviar.</p>
            <p className="mt-3 flex flex-wrap gap-3 text-sm">
              <Link className="text-focus underline" to="/privacidad">Política de privacidad</Link>
              <Link className="text-focus underline" to="/terminos">Términos y condiciones</Link>
            </p>
          </section>
        </aside>
      </div>
    </main>
  )
}

