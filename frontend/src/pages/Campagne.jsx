import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { api } from '../api'
import Header from '../components/Header'
import { VERDICTS, verdictDe } from '../lib/glossaire'
import VerdictBadge from '../components/VerdictBadge'
import { generateCampaignPDF } from '../lib/generatePDF'

// Page d'une campagne : les messages d'une même opération d'un client (Black Friday,
// soldes…), et le rapport de campagne que l'agence remet à son client. Le rapport
// montre toujours la version corrigée de chaque message : il ne doit jamais se lire
// comme une liste de problèmes laissés en l'état.

const CANAUX = {
  email: 'Email', sms: 'SMS', push: 'Notification', social: 'Réseaux sociaux',
  influenceur: 'Influenceur', landing: 'Landing page', publicite: 'Publicité',
  formulaire: 'Formulaire', script: 'Script d’appel', autre: 'Autre',
}

function risques(ligne) {
  const brut = ligne.risks_json
  if (Array.isArray(brut)) return brut
  try { return JSON.parse(brut ?? '[]') } catch { return [] }
}

function dateLongue(d) {
  return d ? new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : ''
}

export default function Campagne() {
  const { id } = useParams()
  const [etat, setEtat] = useState('chargement')
  const [erreur, setErreur] = useState(null)
  const [campagne, setCampagne] = useState(null)
  const [agence, setAgence] = useState(null)
  const [enCours, setEnCours] = useState(false)

  // Chargement : relancé quand `essai` change (bouton « Réessayer »). Les mises à jour
  // d'état se font dans les callbacks de la requête, jamais dans le corps de l'effet.
  const [essai, setEssai] = useState(0)
  useEffect(() => {
    let annule = false
    Promise.all([api.getCampagne(id), api.getAgence().catch(() => null)])
      .then(async ([rc, ra]) => {
        if (annule) return
        if (!rc.ok) {
          const d = await rc.json().catch(() => ({}))
          if (annule) return
          setErreur(rc.status === 404 ? 'Cette campagne est introuvable dans votre compte.' : d.error || 'Le service n’a pas pu charger cette campagne.')
          setEtat('erreur')
          return
        }
        const c = await rc.json()
        const a = ra?.ok ? await ra.json().catch(() => null) : null
        if (annule) return
        if (!ra?.ok) toast.error('Identité de l’agence indisponible : le rapport n’en portera pas le nom')
        setCampagne(c)
        setAgence(a)
        setEtat('pret')
      })
      .catch(() => {
        if (annule) return
        setErreur('Connexion impossible. Vérifiez votre réseau.')
        setEtat('erreur')
      })
    return () => { annule = true }
  }, [id, essai])

  function relancer() {
    setEtat('chargement')
    setErreur(null)
    setEssai(n => n + 1)
  }

  const analyses = campagne?.analyses ?? []
  // Message le plus exposé : à revoir, puis à corriger, puis rien. Le score ne s'affiche plus.
  const pireVerdict = analyses.length
    ? analyses.map(verdictDe).sort((a, b) => VERDICTS[a].ordre - VERDICTS[b].ordre)[0]
    : null
  const nbEleves = analyses.reduce((n, a) => n + risques(a).filter(r => r.severity === 'high').length, 0)
  const lienAjout = `/app?campagne=${encodeURIComponent(id)}${campagne?.client_id ? `&dossier=${encodeURIComponent(campagne.client_id)}` : ''}`

  function telechargerRapport() {
    setEnCours(true)
    try {
      generateCampaignPDF(campagne, analyses, { agence: agence ?? {}, client: campagne.client_nom ?? null })
    } catch (e) {
      console.error(e)
      toast.error('Le rapport n’a pas pu être généré. Réessayez.')
    } finally {
      setEnCours(false)
    }
  }

  return (
    <div className="min-h-screen bg-page-bg">
      <Header />
      <main className="max-w-4xl mx-auto px-4 py-8 flex flex-col gap-6">
        <Link to={campagne?.client_id ? `/dossiers?dossier=${campagne.client_id}` : '/dossiers'} className="text-sm text-primary hover:underline w-fit">
          ← Retour aux dossiers
        </Link>

        {etat === 'chargement' && (
          <div className="bg-surface border border-border rounded-xl p-6 text-sm text-muted" role="status">Chargement de la campagne…</div>
        )}

        {etat === 'erreur' && (
          <div className="bg-surface border border-red-200 rounded-xl p-6 flex flex-col gap-3" role="alert">
            <p className="text-sm text-red-800">{erreur}</p>
            <button onClick={relancer} className="self-start text-sm font-semibold px-4 py-2 rounded-lg border border-border bg-page-bg hover:bg-border">
              Réessayer
            </button>
          </div>
        )}

        {etat === 'pret' && campagne && (
          <>
            <header className="flex flex-col gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">Campagne</p>
              <h1 className="text-2xl font-bold text-text" style={{ overflowWrap: 'anywhere' }}>{campagne.nom}</h1>
              <p className="text-sm text-muted">
                {campagne.client_nom ? <>Client : <span className="text-text font-medium">{campagne.client_nom}</span> · </> : 'Sans dossier client · '}
                créée le {dateLongue(campagne.created_at)}
              </p>
            </header>

            <section className="grid grid-cols-1 sm:grid-cols-3 gap-3" aria-label="Synthèse">
              <div className="bg-surface border border-border rounded-xl p-4 min-w-0">
                <p className="text-xs text-muted">Messages contrôlés</p>
                <p className="text-2xl font-bold text-text tabular-nums">{analyses.length}</p>
              </div>
              <div className="bg-surface border border-border rounded-xl p-4 min-w-0">
                <p className="text-xs text-muted">Message le plus exposé</p>
                <div className="mt-1">{pireVerdict === null ? <span className="text-sm text-muted">—</span> : <VerdictBadge verdict={pireVerdict} />}</div>
              </div>
              <div className="bg-surface border border-border rounded-xl p-4 min-w-0">
                <p className="text-xs text-muted">Points d’attention élevés</p>
                <p className="text-2xl font-bold text-text tabular-nums">{nbEleves}</p>
              </div>
            </section>

            <section className="bg-surface border border-border rounded-xl flex flex-col" aria-labelledby="messages">
              <div className="flex flex-wrap items-center justify-between gap-3 p-4 border-b border-border">
                <h2 id="messages" className="text-base font-bold text-text">Messages de la campagne</h2>
                {agence && !agence.demo && (
                  <Link to={lienAjout} className="text-sm font-semibold px-3 py-1.5 rounded-lg border border-border bg-page-bg hover:bg-border">
                    + Ajouter un message
                  </Link>
                )}
              </div>
              {analyses.length === 0 ? (
                <p className="p-4 text-sm text-muted">
                  Aucun message pour l’instant. Ajoutez l’email, le SMS, la bannière ou la page de l’opération : chacun sera contrôlé, puis réuni dans un seul rapport.
                </p>
              ) : (
                <ul className="divide-y divide-border">
                  {analyses.map(a => (
                    <li key={a.id} className="p-4 flex flex-wrap items-start gap-x-4 gap-y-2">
                      <div className="flex-1 min-w-0 flex flex-col gap-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold text-muted uppercase tracking-wide">{CANAUX[a.channel] ?? a.channel}</span>
                          <VerdictBadge analyse={a} />
                        </div>
                        <p className="text-sm text-text" style={{ overflowWrap: 'anywhere' }}>{a.headline || (a.input_text ?? '').slice(0, 140)}</p>
                        <Link to={`/app?analyse=${a.id}`} className="text-xs font-semibold text-primary hover:underline w-fit">Ouvrir le résultat</Link>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="bg-surface border border-border rounded-xl p-5 flex flex-col gap-3" aria-labelledby="rapport">
              <h2 id="rapport" className="text-base font-bold text-text">Rapport de campagne</h2>
              <p className="text-sm text-muted">
                Un document daté, au nom de {campagne.client_nom ? `« ${campagne.client_nom} »` : 'votre client'}{agence?.nom ? `, à l’identité de votre agence (« ${agence.nom} »)` : ''} : une synthèse, puis chaque message avec ses points d’attention et sa version corrigée.
              </p>
              <button onClick={telechargerRapport} disabled={analyses.length === 0 || enCours}
                className="self-start text-sm font-semibold px-4 py-2.5 rounded-lg bg-primary text-white hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed">
                {enCours ? 'Préparation…' : 'Rapport de campagne (PDF)'}
              </button>
              <p className="text-xs text-muted">
                Ce rapport recense des points d’attention et propose une version corrigée pour chacun. Il ne constitue pas un avis juridique.
              </p>
            </section>
          </>
        )}
      </main>
    </div>
  )
}
