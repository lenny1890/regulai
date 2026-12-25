import { useState, useEffect } from 'react'
import { getToken, ensureAuth } from '../api'

// Il n'y a plus d'écran de connexion : arriver sur l'outil ouvre directement une
// session d'essai (cf. POST /api/auth/demo). Ce composant ne garde donc plus
// l'accès, il attend juste que la session soit prête avant de rendre la page.
export default function AuthGuard({ children }) {
  const [etat, setEtat] = useState(getToken() ? 'pret' : 'chargement')

  useEffect(() => {
    if (etat !== 'chargement') return
    let annule = false
    ensureAuth()
      .then(() => { if (!annule) setEtat(getToken() ? 'pret' : 'echec') })
      .catch(() => { if (!annule) setEtat('echec') })
    return () => { annule = true }
  }, [etat])

  if (etat === 'chargement') return null

  if (etat === 'echec') {
    return (
      <div style={{
        minHeight: '60vh', display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24, textAlign: 'center',
      }}>
        <p style={{ margin: 0, fontSize: 15, fontWeight: 600, color: 'var(--color-text)' }}>
          Session d'essai indisponible
        </p>
        <p style={{ margin: 0, fontSize: 14, color: 'var(--color-muted)', maxWidth: 420 }}>
          Le service n'a pas pu ouvrir de session. Réessayez dans un instant.
        </p>
        <button
          onClick={() => setEtat('chargement')}
          style={{
            marginTop: 4, padding: '9px 20px', fontSize: 14, fontWeight: 600, cursor: 'pointer',
            color: '#fff', background: 'var(--color-primary)', border: 'none', borderRadius: 8,
          }}
        >
          Réessayer
        </button>
      </div>
    )
  }

  return children
}
