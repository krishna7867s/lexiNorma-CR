import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { authRequest } from '../authApi.js'
import logo from '../assets/lexinorma-cr.png'
import './login.css'

export default function ResetPasswordPage() {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const [pending, setPending] = useState(false)
  const [status, setStatus] = useState({})

  async function requestReset(event) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    setPending(true)
    setStatus({})
    try {
      const result = await authRequest('forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ correo: fields.get('correo') }),
      })
      setStatus({ ok: result.message })
    } catch (error) {
      setStatus({ error: error.status ? error.message : 'No se pudo procesar la solicitud.' })
    } finally {
      setPending(false)
    }
  }

  async function submitNewPassword(event) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    setPending(true)
    setStatus({})
    try {
      const result = await authRequest('reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password: fields.get('password') }),
      })
      setStatus({ ok: result.message, done: true })
    } catch (error) {
      setStatus({ error: error.status ? error.message : 'No se pudo actualizar la contraseña.' })
    } finally {
      setPending(false)
    }
  }

  return (
    <main className="login-page">
      <header className="login-masthead">
        <img src={logo} width="1200" height="495" alt="LexiNorma CR" />
        <div className="login-masthead-copy">
          <p className="login-kicker">Recuperación de acceso</p>
          <p className="font-editorial">LexiNorma CR</p>
        </div>
      </header>

      <nav className="login-navigation" aria-label="Navegación de recuperación">
        <Link className="login-primary" to="/login">← Volver al acceso</Link>
        <Link to="/privacidad">Política de privacidad</Link>
        <Link to="/terminos">Términos y condiciones</Link>
      </nav>

      <section className="login-card login-form-card" aria-labelledby="recover-title">
        <header>
          <p className="login-kicker">Credenciales</p>
          <h1 id="recover-title">{token ? 'Definir nueva contraseña' : 'Recuperar contraseña'}</h1>
          <p>
            {token
              ? 'Ingresá tu nueva contraseña de al menos 12 caracteres.'
              : 'Te enviaremos un enlace temporal al correo asociado a tu cuenta.'}
          </p>
        </header>

        {token ? (
          <form className="login-form" aria-busy={pending} onSubmit={submitNewPassword}>
            <div className="login-field">
              <label htmlFor="password">Nueva contraseña</label>
              <input id="password" name="password" type="password" minLength={12} maxLength={72} required />
            </div>
            <button className="login-submit" type="submit" disabled={pending || status.done}>
              {pending ? 'Actualizando…' : 'Guardar contraseña'} <span aria-hidden="true">→</span>
            </button>
          </form>
        ) : (
          <form className="login-form" aria-busy={pending} onSubmit={requestReset}>
            <div className="login-field">
              <label htmlFor="correo">Correo electrónico</label>
              <input id="correo" name="correo" type="email" maxLength={254} required />
            </div>
            <button className="login-submit" type="submit" disabled={pending}>
              {pending ? 'Enviando…' : 'Enviar enlace de recuperación'} <span aria-hidden="true">→</span>
            </button>
          </form>
        )}

        {status.error && <p className="login-error mt-4" role="alert">{status.error}</p>}
        {status.ok && <p className="mt-4 text-ivory" role="status">{status.ok}</p>}
      </section>
    </main>
  )
}
