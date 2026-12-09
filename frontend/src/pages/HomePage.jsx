import { Link } from 'react-router'
import logo from '../assets/lexinorma-cr.png'
import './home.css'

export default function HomePage() {
  return <div className="public-home">
    <a className="public-skip" href="#contenido">Ir al contenido</a>
    <header className="public-header">
      <div className="public-width public-header-inner">
        <Link to="/" aria-label="LexiNorma CR, inicio">
          <img src={logo} width="1200" height="495" alt="" className="public-logo" />
        </Link>
        <nav className="public-nav" aria-label="Navegación pública">
          <a href="#herramientas">Herramientas</a>
          <Link className="public-header-login" to="/login">Iniciar sesión <span aria-hidden="true">↗</span></Link>
        </nav>
      </div>
    </header>

    <main id="contenido" tabIndex={-1}>
      <section className="public-width public-hero" aria-labelledby="public-title">
        <div className="public-intro">
          <p className="public-label">Copiloto jurídico costarricense</p>
          <h1 id="public-title">Cada respuesta jurídica, <em>con su fuente.</em></h1>
          <p className="public-description">Gestioná expedientes, consultá contratos por fecha y revisá la cláusula que respalda cada respuesta. Para cooperativas, bufetes y sus clientes en Costa Rica.</p>
          <div className="public-actions">
            <Link className="public-button" to="/login">Ingresar al portal <span aria-hidden="true">→</span></Link>
            <a className="public-secondary" href="#herramientas">Conocé las herramientas <span aria-hidden="true">↓</span></a>
          </div>
        </div>

        <figure className="public-example">
          <div className="public-example-top">
            <span className="public-label">Modo Rayos X</span>
            <span>Ejemplo ilustrativo</span>
          </div>
          <div className="public-example-body">
            <p>¿Qué plazo indica el contrato?</p>
            <div className="public-citation">
              <p className="public-label">Contrato de servicios · Versión 2</p>
              <blockquote>«Para terminar el contrato, se exige un <mark>preaviso de 30 días</mark>».</blockquote>
              <p className="public-citation-source">Cláusula 4 · Referencia documental</p>
            </div>
          </div>
          <figcaption>Rayos X muestra el fragmento citado y la versión del documento.</figcaption>
        </figure>
      </section>

      <section id="herramientas" className="public-width public-tools" aria-labelledby="public-tools-title">
        <h2 id="public-tools-title">Herramientas del portal</h2>
        <dl className="public-tools-grid">
          <div>
            <dt>Expedientes</dt>
            <dd>Consultá los casos a los que tenés acceso y sus documentos desde un solo lugar.</dd>
          </div>
          <div>
            <dt>Historial de versiones</dt>
            <dd>Revisá qué contrato estaba vigente en la fecha que estás consultando.</dd>
          </div>
          <div>
            <dt>Modo Rayos X</dt>
            <dd>Abrí el fragmento citado y verificá la fuente de la respuesta.</dd>
          </div>
        </dl>
      </section>
    </main>

    <footer className="public-footer">
      <div className="public-width public-footer-inner">
        <span>LexiNorma CR</span>
        <nav aria-label="Información legal">
          <Link to="/privacidad">Privacidad</Link>
          <Link to="/terminos">Términos y condiciones</Link>
        </nav>
      </div>
    </footer>
  </div>
}
