import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes, useOutletContext } from 'react-router'
import '@fontsource-variable/newsreader'
import '@fontsource-variable/hanken-grotesk'
import LoginPage from './pages/LoginPage.jsx'
import CasesPage from './pages/CasesPage.jsx'
import PanelPage from './pages/PanelPage.jsx'
import AgentsPage from './pages/AgentsPage.jsx'
import LegalPage from './pages/LegalPage.jsx'
import './styles.css'

function PanelIndex() {
  const { roles } = useOutletContext()
  return roles.includes('Cliente') ? <CasesPage /> : <Navigate to="/panel/agentes" replace />
}

createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/panel" element={<PanelPage />}>
        <Route index element={<PanelIndex />} />
        <Route path="agentes" element={<AgentsPage />} />
        <Route path="agentes/:agentId" element={<AgentsPage />} />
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
  </BrowserRouter>,
)
