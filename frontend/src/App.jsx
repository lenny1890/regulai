import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import ErrorBoundary from './components/ErrorBoundary'
import AuthGuard from './components/AuthGuard'
import Landing from './pages/Landing'
import Analyse from './pages/Analyse'
import Dashboard from './pages/Dashboard'
import History from './pages/History'
import Pricing from './pages/Pricing'
import Dossiers from './pages/Dossiers'
import Diligence from './pages/Diligence'
import Campagne from './pages/Campagne'
import { MentionsLegales, Confidentialite } from './pages/Legal'

function Protected({ children }) {
  return <AuthGuard>{children}</AuthGuard>
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/mentions-legales" element={<MentionsLegales />} />
          <Route path="/confidentialite" element={<Confidentialite />} />
          {/* Plus d'écran de connexion : on essaie l'outil directement.
              Les anciennes URL sont redirigées pour ne pas casser un lien
              existant (Login.jsx et Register.jsx restent dans le dépôt, prêts à
              être rebranchés le jour où l'on ouvrira de vrais comptes). */}
          <Route path="/login" element={<Navigate to="/app" replace />} />
          <Route path="/register" element={<Navigate to="/app" replace />} />
          <Route path="/app" element={<Protected><Analyse /></Protected>} />
          <Route path="/dossiers" element={<Protected><Dossiers /></Protected>} />
          <Route path="/diligence/:id" element={<Protected><Diligence /></Protected>} />
          <Route path="/campagnes/:id" element={<Protected><Campagne /></Protected>} />
          <Route path="/historique" element={<Protected><History /></Protected>} />
          <Route path="/dashboard" element={<Protected><Dashboard /></Protected>} />
          <Route path="/pricing" element={<Protected><Pricing /></Protected>} />
        </Routes>
      </BrowserRouter>
    </ErrorBoundary>
  )
}
