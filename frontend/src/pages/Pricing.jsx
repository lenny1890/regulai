import { Link } from 'react-router-dom'
import Header from '../components/Header'

// Grille de l'option A retenue le 14 octobre 2026 :
// un prix par campagne, que l'agence intègre à son devis, plutôt qu'un abonnement.
// Prix de lancement, jamais testés auprès d'un vrai acheteur : les premières ventes
// les confirmeront. La commande se fait par email et la facturation par virement ;
// le paiement en ligne (Stripe) reste désactivé tant que l'offre n'est pas validée.
const CONTACT = import.meta.env.VITE_CONTACT_EMAIL

const OFFRES = [
  {
    id: 'message',
    nom: 'Un message',
    prix: '0 €',
    description: 'Pour juger sur pièce',
    points: ['Un email, un SMS ou une page à la fois', 'Points d’attention et fondements', 'Version corrigée', 'Sans carte bancaire'],
    action: { libelle: 'Contrôler un message', to: '/app' },
  },
  {
    id: 'campagne',
    nom: 'Contrôle de campagne',
    prix: '190 € HT',
    sous: 'par campagne',
    description: 'Une opération complète d’un client',
    points: ['Jusqu’à 10 messages d’une même opération', 'Version corrigée de chaque message', 'Rapport de campagne daté, à votre logo', 'Livré sous 24 h ouvrées'],
    action: { libelle: 'Commander', sujet: 'Contrôle de campagne' },
    mis: true,
  },
  {
    id: 'saison',
    nom: 'Saison des promotions',
    prix: '490 € HT',
    sous: 'par client',
    description: 'Fêtes de fin d’année et soldes d’hiver',
    points: ['Jusqu’à 3 campagnes', 'Un rapport par campagne', 'Dossier client conservé'],
    action: { libelle: 'Commander', sujet: 'Saison des promotions' },
  },
]

function BoutonOffre({ offre }) {
  const classe = `mt-auto w-full text-center text-sm font-semibold py-2.5 rounded-lg transition-all ${
    offre.mis ? 'bg-white text-primary hover:bg-white/90' : 'bg-page-bg border border-border text-text hover:bg-border'
  }`
  if (offre.action.to) return <Link to={offre.action.to} className={classe}>{offre.action.libelle}</Link>
  if (!CONTACT) return <Link to="/app" className={classe}>Essayer d’abord</Link>
  const href = `mailto:${CONTACT}?subject=${encodeURIComponent(offre.action.sujet)}`
  return <a href={href} className={classe}>{offre.action.libelle}</a>
}

export default function Pricing() {
  return (
    <div className="min-h-screen bg-page-bg">
      <Header />

      <main className="max-w-5xl mx-auto px-4 py-12">
        <div className="text-center mb-10">
          <h1 className="text-3xl font-bold text-text mb-3">Un prix par campagne</h1>
          <p className="text-muted text-sm max-w-md mx-auto">
            À intégrer au devis de votre client. Pas d’abonnement à justifier en dehors des périodes de promotion.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-10">
          {OFFRES.map(o => (
            <div
              key={o.id}
              className={`border rounded-xl p-6 flex flex-col relative min-w-0 ${o.mis ? 'border-primary shadow-lg' : 'bg-surface border-border shadow-sm'}`}
              style={o.mis ? { background: 'oklch(0.46 0.19 268)' } : undefined}
            >
              <div className="mb-5">
                <h2 className={`text-lg font-bold ${o.mis ? 'text-white' : 'text-text'}`}>{o.nom}</h2>
                <p className={`text-xs mt-0.5 ${o.mis ? 'text-white/70' : 'text-muted'}`}>{o.description}</p>
                <div className="mt-3 flex items-baseline gap-1.5 flex-wrap">
                  <span className={`text-3xl font-extrabold ${o.mis ? 'text-white' : 'text-text'}`}>{o.prix}</span>
                  {o.sous && <span className={`text-sm ${o.mis ? 'text-white/60' : 'text-muted'}`}>{o.sous}</span>}
                </div>
              </div>
              <ul className="space-y-2.5 mb-6 flex-1">
                {o.points.map(p => (
                  <li key={p} className={`flex items-start gap-2 text-sm ${o.mis ? 'text-white/90' : 'text-text'}`}>
                    <svg className={`w-4 h-4 flex-shrink-0 mt-0.5 ${o.mis ? 'text-white/80' : 'text-emerald-500'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                    {p}
                  </li>
                ))}
              </ul>
              <BoutonOffre offre={o} />
            </div>
          ))}
        </div>

        <p className="text-center text-xs text-muted">
          Prix de lancement pour la saison 2026-2027. Commande par email, facturation par virement.
          {CONTACT && <> Contact : <span className="select-all font-medium text-text">{CONTACT}</span></>}
        </p>
      </main>
    </div>
  )
}
