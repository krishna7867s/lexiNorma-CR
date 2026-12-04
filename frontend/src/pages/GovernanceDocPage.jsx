import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { apiRequest } from '../authApi.js'
import logo from '../assets/lexinorma-cr.png'
import './login.css'

export default function GovernanceDocPage({ kind }) {
  const [docs, setDocs] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    apiRequest('gobernanza/documentos', { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setDocs(data) })
      .catch(() => { if (!controller.signal.aborted) setError('No se pudo cargar el documento legal.') })
    return () => controller.abort()
  }, [])

  const doc = docs ? (kind === 'privacy' ? docs.privacyPolicy : docs.termsAndConditions) : null

  return (
    <main className="login-page">
      <header className="login-masthead">
        <img src={logo} width="1200" height="495" alt="LexiNorma CR" />
        <div className="login-masthead-copy">
          <p className="login-kicker">Gobernanza · Ley N.° 8968</p>
          <p className="font-editorial">LexiNorma CR</p>
        </div>
      </header>

      <nav className="login-navigation" aria-label="Documentos legales">
        <Link className="login-primary" to="/login">← Volver al acceso</Link>
        <Link to="/privacidad">Política de privacidad</Link>
        <Link to="/terminos">Términos y condiciones</Link>
      </nav>

      <article className="login-card">
        {error && <p className="login-error" role="alert">{error}</p>}
        {!doc && !error && <p role="status" className="text-silver">Cargando documento…</p>}
        {doc && (
          <div className="grid gap-5">
            <header className="grid gap-1">
              <p className="login-kicker">Versión {doc.version} · Actualizado {doc.updatedAt}</p>
              <h1>{doc.title}</h1>
              <p className="text-silver">{docs.law}</p>
            </header>
            {doc.sections.map(section => (
              <section key={section.heading} className="grid gap-2 border-t border-line pt-4">
                <h2>{section.heading}</h2>
                <p className="text-silver leading-relaxed">{section.body}</p>
              </section>
            ))}
          </div>
        )}
      </article>
    </main>
  )
}
