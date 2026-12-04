import { useState } from 'react'
import { Link } from 'react-router'
import { authRequest } from '../authApi.js'
import logo from '../assets/lexinorma-cr.png'
import './login.css'

export default function RegisterPage() {
  const [showPassword, setShowPassword] = useState(false)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')
  const [created, setCreated] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = new FormData(form)
    setPending(true)
    setMessage('')

    try {
      await authRequest('register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nombre_completo: fields.get('nombre_completo'),
          correo: fields.get('correo'),
          password: fields.get('password'),
          acepta_privacidad: fields.get('acepta_privacidad') === 'on',
          acepta_terminos: fields.get('acepta_terminos') === 'on',
        }),
      })
      setCreated(true)
      form.reset()
    } catch (error) {
      setMessage(error.status ? error.message : 'No se pudo completar el registro.')
    } finally {
      setPending(false)
    }
  }

  return (
    <main className="login-page">
      <header className="login-masthead">
        <img src={logo} width="1200" height="495" alt="LexiNorma CR" />
        <div className="login-masthead-copy">
          <p className="login-kicker">Registro de clientes</p>
          <p className="font-editorial">LexiNorma CR</p>
        </div>
      </header>

      <nav className="login-navigation" aria-label="Navegación de registro">
        <Link className="login-primary" to="/login">← Volver al acceso</Link>
        <Link to="/privacidad">Política de privacidad</Link>
        <Link to="/terminos">Términos y condiciones</Link>
      </nav>

      <section className="login-card login-form-card" aria-labelledby="register-title">
        <header>
          <p className="login-kicker">Cuenta nueva · Ley N.° 8968</p>
          <h1 id="register-title">Crear cuenta de cliente</h1>
          <p>Las cuentas registradas desde este portal reciben únicamente el rol de Cliente.</p>
        </header>

        {created ? (
          <div className="mt-6 grid gap-4" role="status">
            <p className="text-ivory">Tu cuenta fue creada y tu aceptación de privacidad y términos quedó registrada.</p>
            <Link className="login-submit" to="/login">Ir a iniciar sesión <span aria-hidden="true">→</span></Link>
          </div>
        ) : (
          <form className="login-form" aria-busy={pending} onSubmit={handleSubmit}>
            <div className="login-field">
              <label htmlFor="nombre_completo">Nombre completo</label>
              <input id="nombre_completo" name="nombre_completo" type="text" maxLength={160} required />
            </div>
            <div className="login-field">
              <label htmlFor="correo">Correo electrónico</label>
              <input id="correo" name="correo" type="email" maxLength={254} autoComplete="email" required />
            </div>
            <div className="login-field">
              <label htmlFor="password">Contraseña (mínimo 12 caracteres)</label>
              <div className="login-password">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  minLength={12}
                  maxLength={72}
                  autoComplete="new-password"
                  required
                />
                <button
                  type="button"
                  aria-controls="password"
                  onClick={() => setShowPassword(visible => !visible)}
                >
                  {showPassword ? 'Ocultar' : 'Mostrar'}
                </button>
              </div>
            </div>
            <label className="flex items-start gap-3 text-sm text-silver">
              <input type="checkbox" name="acepta_privacidad" className="mt-1" required />
              <span>
                He leído y acepto la{' '}
                <Link to="/privacidad" className="text-focus underline">Política de Privacidad</Link>
                {' '}(Ley N.° 8968).
              </span>
            </label>
            <label className="flex items-start gap-3 text-sm text-silver">
              <input type="checkbox" name="acepta_terminos" className="mt-1" required />
              <span>
                Acepto los{' '}
                <Link to="/terminos" className="text-focus underline">Términos y Condiciones</Link>
                {' '}sobre el uso de agentes de IA.
              </span>
            </label>
            <button className="login-submit" type="submit" disabled={pending}>
              {pending ? 'Registrando…' : 'Crear cuenta'} <span aria-hidden="true">→</span>
            </button>
            {message && <p className="login-error" role="alert">{message}</p>}
          </form>
        )}
      </section>
    </main>
  )
}
