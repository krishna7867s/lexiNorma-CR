import { useState } from 'react'
import { Link } from 'react-router'
import { authRequest } from '../authApi.js'
import AccessMasthead from './AccessMasthead.jsx'

export default function RegisterPage() {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [submitted, setSubmitted] = useState(false)

  async function submit(event) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    setPending(true)
    setError('')
    try {
      await authRequest('register', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nombre_completo: data.get('nombre_completo'), correo: data.get('correo'),
          password: data.get('password'), acepta_privacidad: data.get('acepta_privacidad') === 'on',
          acepta_terminos: data.get('acepta_terminos') === 'on' }) })
      form.reset()
      setSubmitted(true)
    } catch (requestError) { setError(requestError.message) }
    finally { setPending(false) }
  }

  return <main className="login-page">
    <AccessMasthead label="Solicitud de acceso" title="LexiNorma CR" />
    <section className="login-card login-form-card mt-8 max-w-3xl" aria-labelledby="request-access-title">
      {submitted ? <div role="status"><span className="login-number">SOLICITUD RECIBIDA</span>
        <h1 id="request-access-title" className="mt-3 font-editorial text-4xl">La cuenta está pendiente de revisión</h1>
        <p className="mt-4 text-silver">Administración revisará tu solicitud. No podés iniciar sesión ni consultar expedientes hasta que la aprueben y te asignen el acceso.</p>
        <Link className="login-submit mt-7" to="/login">Volver al acceso <span aria-hidden="true">↗</span></Link>
      </div> : <>
        <span className="login-number">NUEVA SOLICITUD · PERFIL CLIENTE</span>
        <h1 id="request-access-title" className="mt-3 font-editorial text-4xl">Solicitá acceso</h1>
        <p className="mt-4 text-silver">Creá una solicitud para una cuenta de Cliente. Administración debe verificarla y aprobarla antes de habilitar el ingreso.</p>
        <form className="login-form" onSubmit={submit} aria-busy={pending}>
          <div className="login-field"><label htmlFor="nombre_completo">Nombre completo</label><input id="nombre_completo" name="nombre_completo" autoComplete="name" maxLength={160} required /></div>
          <div className="login-field"><label htmlFor="correo">Correo electrónico</label><input id="correo" name="correo" type="email" autoComplete="email" maxLength={254} required /></div>
          <div className="login-field"><label htmlFor="password">Contraseña (mínimo 12 caracteres)</label><input id="password" name="password" type="password" autoComplete="new-password" minLength={12} maxLength={72} required /></div>
          <label className="flex items-start gap-3 text-sm text-silver"><input type="checkbox" name="acepta_privacidad" className="mt-1" required /><span>Leí y acepto la <Link to="/privacidad" className="text-focus underline">Política de Privacidad</Link>.</span></label>
          <label className="flex items-start gap-3 text-sm text-silver"><input type="checkbox" name="acepta_terminos" className="mt-1" required /><span>Acepto los <Link to="/terminos" className="text-focus underline">Términos y Condiciones</Link>.</span></label>
          <button className="login-submit" type="submit" disabled={pending}>{pending ? 'Enviando solicitud…' : 'Enviar solicitud'} <span aria-hidden="true">↗</span></button>
          {error && <p className="login-error" role="alert">{error}</p>}
          <p className="text-sm text-silver">¿Ya tenés cuenta? <Link className="text-focus underline" to="/login">Iniciá sesión</Link></p>
        </form>
      </>}
    </section>
  </main>
}
