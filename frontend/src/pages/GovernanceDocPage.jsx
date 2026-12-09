import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { apiRequest } from '../authApi.js'
import AccessMasthead from './AccessMasthead.jsx'

export default function GovernanceDocPage({ kind }) {
  const { hash } = useLocation()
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
  useEffect(() => {
    if (!doc || !/^#seccion-\d+$/u.test(hash)) return
    const section = document.getElementById(hash.slice(1))
    section?.focus()
    section?.scrollIntoView({ block: 'start' })
  }, [doc, hash])

  return (
    <main className="login-page">
      <AccessMasthead label="Gobernanza · Ley N.° 8968" />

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
            {doc.sections.map((section, index) => (
              <section key={section.heading} id={`seccion-${index + 1}`} tabIndex={-1} className="grid gap-2 border-t border-line pt-4">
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
