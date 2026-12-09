import { Link } from 'react-router'
import { ThemeControl } from '../theme.jsx'
import logo from '../assets/lexinorma-cr.png'
import './login.css'

export default function AccessMasthead({ label, title = 'LexiNorma CR' }) {
  return <header className="login-masthead">
    <Link to="/" className="login-brand"><img src={logo} width="1200" height="495" alt="LexiNorma CR, inicio" /></Link>
    <div className="login-masthead-copy">
      <p className="login-kicker">{label}</p>
      <p className="font-editorial">{title}</p>
    </div>
    <ThemeControl />
  </header>
}
