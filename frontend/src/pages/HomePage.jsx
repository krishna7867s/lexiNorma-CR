import { useRef, useState } from 'react'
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

        <ContractPreview />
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

const views = [
  { id: 'expediente', label: 'Expediente', title: 'Contrato de servicios', note: 'El expediente reúne sus documentos y las consultas relacionadas.' },
  { id: 'vigencia', label: 'Versiones', title: 'Historial de vigencia', note: 'Elegí la fecha de referencia antes de aplicar una cláusula.' },
  { id: 'cita', label: 'Rayos X', title: '¿Qué plazo indica el contrato?', note: 'La cita conserva el número de cláusula y la versión consultada.' },
]

function ContractPreview() {
  const [active, setActive] = useState('cita')
  const [version, setVersion] = useState('2')
  const citationButton = useRef(null)
  const view = views.find(item => item.id === active)
  function openVersion(value) {
    setVersion(value)
    setActive('cita')
    citationButton.current?.focus()
  }
  return <figure className="public-example" id="ejemplo" aria-label="Ejemplo interactivo de consulta contractual">
    <div className="public-example-top">
      <span className="public-label">Consulta contractual</span>
      <span>Ejemplo ficticio</span>
    </div>
    <div className="public-example-views" role="group" aria-label="Vistas del ejemplo">
      {views.map(item => <button key={item.id} type="button" ref={item.id === 'cita' ? citationButton : undefined} aria-pressed={active === item.id}
        aria-controls="public-example-content" onClick={() => setActive(item.id)}>{item.label}</button>)}
    </div>
    <div id="public-example-content" className="public-example-body" aria-live="polite">
      <div className="public-example-frame" key={active}>
      <p>{view.title}</p>
      {active === 'expediente' && <dl className="public-preview-record">
        <div><dt>Expediente</dt><dd>EXP-EJEMPLO</dd></div>
        <div><dt>Documento</dt><dd>Contrato de servicios</dd></div>
        <div><dt>Estado</dt><dd>En trámite</dd></div>
      </dl>}
      {active === 'vigencia' && <div className="public-preview-record" role="group" aria-label="Elegir versión para Rayos X">
        <button type="button" aria-pressed={version === '2'} onClick={() => openVersion('2')}>
          <span>Versión 2</span><span>Desde el 1 de junio de 2026 <span aria-hidden="true">→</span></span>
        </button>
        <button type="button" aria-pressed={version === '1'} onClick={() => openVersion('1')}>
          <span>Versión 1</span><span>Hasta el 31 de mayo de 2026 <span aria-hidden="true">→</span></span>
        </button>
      </div>}
      {active === 'cita' && <div className="public-citation">
        <p className="public-label">Contrato de servicios · Versión {version}</p>
        <blockquote>«Para terminar el contrato, se exige un <mark key={version}>preaviso de {version === '2' ? 30 : 10} días</mark>».</blockquote>
        <p className="public-citation-source">Cláusula 4 · Referencia documental</p>
      </div>}
      </div>
    </div>
    {active === 'cita' && <div className="public-version-picker" role="group" aria-label="Comparar vigencias del contrato ficticio">
      <button type="button" aria-pressed={version === '1'} onClick={() => setVersion('1')}>31 may. 2026</button>
      <button type="button" aria-pressed={version === '2'} onClick={() => setVersion('2')}>1 jun. 2026</button>
    </div>}
    <figcaption>{view.note}</figcaption>
  </figure>
}
