import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes, useOutletContext } from 'react-router'
import '@fontsource-variable/newsreader'
import '@fontsource-variable/hanken-grotesk'
import HomePage from './pages/HomePage.jsx'
import LoginPage from './pages/LoginPage.jsx'
import CasesPage from './pages/CasesPage.jsx'
import CaseManagementPage from './pages/CaseManagementPage.jsx'
import AccessManagementPage from './pages/AccessManagementPage.jsx'
import UserManagementPage from './pages/UserManagementPage.jsx'
import PanelPage from './pages/PanelPage.jsx'
import AgentsPage from './pages/AgentsPage.jsx'
import LegalPage from './pages/LegalPage.jsx'
import RegisterPage from './pages/RegisterPage.jsx'
import ResetPasswordPage from './pages/ResetPasswordPage.jsx'
import GovernanceDocPage from './pages/GovernanceDocPage.jsx'
import NormativaPage from './pages/NormativaPage.jsx'
import ProfilePage from './pages/ProfilePage.jsx'
import { ThemeProvider } from './theme.jsx'
import './styles.css'

function PanelIndex() {
  const { roles } = useOutletContext()
  return roles.includes('Cliente') ? <CasesPage /> : <Navigate to="/panel/agentes" replace />
}

createRoot(document.getElementById('root')).render(
  <ThemeProvider>
  <BrowserRouter>
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/registro" element={<RegisterPage />} />
      <Route path="/recuperar" element={<ResetPasswordPage />} />
      <Route path="/privacidad" element={<GovernanceDocPage kind="privacy" />} />
      <Route path="/terminos" element={<GovernanceDocPage kind="terms" />} />
      <Route path="/panel" element={<PanelPage />}>
        <Route index element={<PanelIndex />} />
        <Route path="agentes" element={<AgentsPage />} />
        <Route path="agentes/:agentId" element={<AgentsPage />} />
        <Route path="normativa" element={<NormativaPage />} />
        <Route path="normativa/:reference" element={<NormativaPage />} />
        <Route path="perfil" element={<ProfilePage />} />
        <Route path="gestion/expedientes" element={<CaseManagementPage />} />
        <Route path="gestion/acceso" element={<AccessManagementPage />} />
        <Route path="gestion/usuarios" element={<UserManagementPage />} />
        <Route path="expedientes/:code" element={<CasesPage />} />
        <Route path="expedientes/:code/documentos/:documentId" element={<CasesPage />} />
        <Route path="expedientes/:code/juridico" element={<LegalPage />} />
        <Route path="expedientes/:code/juridico/citas/:fragment" element={<LegalPage />} />
      </Route>
      <Route path="*" element={<main className="p-8">
        <h1 className="font-editorial text-4xl">Página no encontrada</h1>
        <a className="mt-4 inline-block underline" href="/login">Ir al acceso</a>
      </main>} />
    </Routes>
  </BrowserRouter>
  </ThemeProvider>,
)
