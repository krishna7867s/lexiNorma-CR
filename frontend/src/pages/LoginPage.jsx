import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { authRequest } from '../authApi.js'
import AccessMasthead from './AccessMasthead.jsx'

const accessProfiles = [
  ['01', 'Cliente', 'Sus expedientes, documentos y consultas autorizadas.'],
  ['02', 'Colaborador', 'Expedientes asignados y herramientas de trabajo.'],
  ['03', 'Auditor', 'Revisión y trazabilidad de operaciones autorizadas.'],
  ['04', 'Administrador', 'Gestión de usuarios, permisos y configuración.'],
]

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
      if (result?.roles?.length) { setRoles(result.roles); return }
      navigate('/panel', { replace: true })
    } catch (error) {
      form.elements.password.value = ''
      setShowPassword(false)
      setMessage(error.status ? error.message : 'No se pudo conectar con el servicio de acceso.')
    } finally { setPending(false) }
  }

  return <main className="login-page">
    <AccessMasthead label="Acceso institucional" title="LexiNorma CR" />
    <div className="login-intro">
      <div><p className="login-kicker">Inteligencia normativa · Costa Rica</p><h1>Acceso a tu espacio de trabajo</h1>
        <p>Consultá normativa y expedientes según los permisos asignados a tu cuenta.</p></div>
      <span className="login-status"><i aria-hidden="true" /> Acceso por cuenta autorizada</span>
    </div>
    <nav className="login-profiles" aria-label="Perfiles de acceso">
      {accessProfiles.map(([number, name, description]) => <a href="#perfiles" key={name}>
        <span className="profile-index">{number}</span><span><strong>{name}</strong><small>{description}</small></span>
      </a>)}
    </nav>
    <div className="login-grid">
      <section id="acceso" className="login-card login-form-card" aria-labelledby="login-title">
        <header className="login-card-heading"><span className="login-number">01 / ACCESO</span>
          <h2 id="login-title">Ingresá a LexiNorma</h2><p>Usá las credenciales que te asignó Administración.</p>
        </header>
        <form className="login-form" aria-busy={pending} onSubmit={handleSubmit}>
          <div className="login-field"><label htmlFor="email">Correo electrónico</label>
            <input id="email" name="email" type="email" placeholder="nombre@organizacion.cr" autoComplete="username" onChange={() => setRoles([])} required />
          </div>
          <div className="login-field"><label htmlFor="password">Contraseña</label><div className="login-password">
            <input id="password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" required />
            <button type="button" aria-controls="password" aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'} onClick={() => setShowPassword(value => !value)}>{showPassword ? 'Ocultar' : 'Mostrar'}</button>
          </div></div>
          {roles.length > 0 && <div className="login-field"><label htmlFor="login-role">Rol activo</label>
            <select id="login-role" name="rol" autoFocus required><option value="">Elegí un rol para ingresar</option>{roles.map(role => <option key={role}>{role}</option>)}</select>
          </div>}
          <button className="login-submit" type="submit" disabled={pending}>{pending ? 'Ingresando…' : 'Ingresar a mi espacio'} <span aria-hidden="true">↗</span></button>
          {message && <p className="login-error" role="alert">{message}</p>}
          <div className="login-form-foot"><span>Acceso habilitado por Administración</span><Link to="/recuperar">¿Olvidaste tu contraseña?</Link></div>
          <p className="text-sm text-silver">¿No tenés cuenta? <Link className="text-focus underline" to="/registro">Solicitá acceso</Link></p>
        </form>
      </section>
      <aside className="login-sidebar">
        <section id="perfiles" className="login-card login-access" aria-labelledby="login-access-title">
          <span className="login-number">02 / PERMISOS</span><h2 id="login-access-title">Cada cuenta tiene un alcance definido</h2>
          <p>El rol y las asignaciones de la cuenta determinan qué información puede consultar. No se puede elegir un rol desde esta pantalla.</p>
          <blockquote>La información jurídica se consulta con contexto, fuentes y permisos.</blockquote>
        </section>
        <section className="login-card login-help" aria-labelledby="login-help-title"><span className="login-number">03 / AYUDA</span>
          <h2 id="login-help-title">¿Todavía no tenés acceso?</h2><p>Solicitá una cuenta a la persona administradora de tu organización. Las cuentas se crean y asignan desde el área de Administración.</p>
          <div className="login-legal-links"><Link to="/privacidad">Privacidad</Link><Link to="/terminos">Términos y condiciones</Link></div>
        </section>
      </aside>
    </div>
    <footer className="login-footer"><span>LEXINORMA CR</span><span>Plataforma de apoyo jurídico · Costa Rica</span></footer>
  </main>
}
