import { Link } from 'react-router'
import { ThemeControl } from '../theme.jsx'
import './home.css'

export default function HomePage() {
  return <div className="public-home">
    <a className="public-skip" href="#contenido">Ir al contenido</a>
    <header className="public-header">
      <div className="public-width public-header-inner">
        <Link to="/" aria-label="LexiNorma CR, inicio" className="editorial-brand">LexiNorma <em>CR</em></Link>
        <nav className="public-nav" aria-label="Navegación pública">
          <a className="public-tools-link" href="#herramientas">Herramientas</a>
          <ThemeControl />
          <Link className="public-header-login" to="/login">Iniciar sesión <span aria-hidden="true">↗</span></Link>
        </nav>
      </div>
    </header>

    <main id="contenido" tabIndex={-1}>
      <section className="public-hero-stage" aria-labelledby="public-title">
      <div className="public-width public-hero">
        <div className="public-intro">
          <p className="public-label">Copiloto jurídico costarricense</p>
          <h1 id="public-title">Tu trabajo jurídico, <em>en un solo lugar.</em></h1>
          <p className="public-description">El portal de cooperativas y bufetes de Costa Rica para atender consultas de clientes, gestionar expedientes y revisar contratos, normativa y documentos.</p>
          <div className="public-actions">
            <Link className="public-button" to="/login">Ingresar al portal <span aria-hidden="true">→</span></Link>
            <a className="public-secondary" href="#herramientas">Explorá las herramientas <span aria-hidden="true">↓</span></a>
          </div>
        </div>

        <PrivateWorkspace />
      </div>
      </section>

      <section id="herramientas" className="public-width public-tools" aria-labelledby="public-tools-title">
        <h2 id="public-tools-title">¿Qué podés hacer en LexiNorma?</h2>
        <dl className="public-tools-grid">
          <div>
            <dt>Consultas y seguimiento</dt>
            <dd>Enviá una consulta sobre tu expediente y seguí el estado y la respuesta del equipo desde el portal.</dd>
          </div>
          <div>
            <dt>Expedientes y documentos</dt>
            <dd>Accedé a los expedientes autorizados, sus documentos y el historial de versiones de los contratos.</dd>
          </div>
          <div>
            <dt>Normativa y fuentes</dt>
            <dd>Consultá la biblioteca de normativa costarricense y abrí el pasaje citado en Modo Rayos X cuando haya respaldo.</dd>
          </div>
          <div>
            <dt>Contratos y adendas</dt>
            <dd>Compará una propuesta con el contrato aplicable para detectar diferencias que el equipo debe revisar.</dd>
          </div>
          <div>
            <dt>Facturas y reportes</dt>
            <dd>Revisá comprobantes, consultá tipos de cambio y generá reportes según los permisos de tu cuenta.</dd>
          </div>
          <div>
            <dt>Privacidad y comunicados</dt>
            <dd>Revisá formularios y prepará borradores de comunicados para que el equipo tome la decisión final.</dd>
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

function PrivateWorkspace() {
  return <aside className="public-example" aria-labelledby="public-workspace-title">
    <div className="public-example-top">
      <span className="public-label">Acceso por rol</span>
    </div>
    <div className="public-example-body">
      <div className="public-example-frame">
        <p id="public-workspace-title">El expediente reúne el trabajo del equipo.</p>
        <dl className="public-preview-record">
          <div><dt>Cliente</dt><dd>Documentos y seguimiento de consultas</dd></div>
          <div><dt>Colaborador</dt><dd>Revisión contractual y atención de casos</dd></div>
          <div><dt>Administración y auditoría</dt><dd>Permisos y trazabilidad</dd></div>
        </dl>
      </div>
    </div>
  </aside>
}
