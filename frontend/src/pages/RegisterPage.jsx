import { Link } from 'react-router'
import AccessMasthead from './AccessMasthead.jsx'

export default function RegisterPage() {
  return <main className="login-page">
    <AccessMasthead label="Acceso institucional" title="LexiNorma CR" />
    <section className="login-card login-form-card mt-8 max-w-3xl" aria-labelledby="request-access-title">
      <span className="login-number">CUENTAS ADMINISTRADAS</span>
      <h1 id="request-access-title" className="mt-3 font-editorial text-4xl">El acceso requiere una cuenta autorizada</h1>
      <p className="mt-4 text-silver">Las cuentas y los roles los crea la persona administradora de tu organización. Contactala para solicitar acceso a LexiNorma CR.</p>
      <Link className="login-submit mt-7" to="/login">Volver al acceso <span aria-hidden="true">↗</span></Link>
    </section>
  </main>
}
