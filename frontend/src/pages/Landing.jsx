import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'

// Page d'accueil — option A retenue le 14 octobre 2026 :
// le contrôle des campagnes promotionnelles (Black Friday, soldes) que les agences
// préparent pour leurs clients, vendu par campagne avec un rapport daté à leur logo.
//
// Règles d'écriture de cette page :
// - aucune preuve sociale inventée (pas de logos, de témoignages ni de « déjà utilisé par ») ;
// - aucun fondement écrit en dur qui ne figure pas dans le référentiel du serveur ;
// - les chiffres de contrôle cités renvoient à leur source ;
// - les prix sont des prix de lancement, à confirmer par les premières ventes.

const navy = '#1e3a5f'
const navyLight = '#2a4f7c'
const red = '#dc2626'
const accent = '#10b981'
const btnRadius = 40

// Adresse de commande. Sans elle, les boutons de commande mènent à l'essai.
const CONTACT = import.meta.env.VITE_CONTACT_EMAIL
const lienCommande = CONTACT
  ? `mailto:${CONTACT}?subject=${encodeURIComponent('Contrôle de campagne')}`
  : '/app'

const SOURCES = [
  { label: 'info.gouv.fr — « Black Friday » : attention aux fausses promotions', href: 'https://www.info.gouv.fr/actualite/black-friday-attention-aux-fausses-promotions' },
  { label: 'Deloitte Avocats — réductions de prix et pratiques trompeuses', href: 'https://blog.avocats.deloitte.fr/reduction-de-prix-et-pratiques-commerciales-trompeuses-la-dgccrf-maintient-sa-vigilance/' },
  { label: 'Rapport d’activité 2025 de la DGCCRF', href: 'https://www.economie.gouv.fr/files/files/directions_services/dgccrf/media-document/Rapport-activite-2025-DGCCRF_0.pdf' },
]

const CSS = `
.lp-root a:focus-visible, .lp-root button:focus-visible { outline: 2px solid #10b981; outline-offset: 3px; border-radius: 6px; }
.lp-root section[id] { scroll-margin-top: 76px; }
.lp-root h1, .lp-root h2 { text-wrap: balance; }
@media (prefers-reduced-motion: reduce) { .lp-root * { transition: none !important; } }
.lp-wrap { max-width: 1120px; margin: 0 auto; padding: 0 16px; }
.lp-hero { display: grid; grid-template-columns: 1.05fr 1fr; gap: 56px; align-items: center; }
.lp-hero > * { min-width: 0; }
.lp-grid-4 { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }
.lp-grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 20px; }
.lp-nav-links { display: flex; align-items: center; gap: 28px; }
@media (max-width: 960px) {
  .lp-hero { grid-template-columns: 1fr; gap: 40px; }
  .lp-grid-4 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .lp-grid-3 { grid-template-columns: 1fr; }
}
@media (max-width: 560px) {
  .lp-grid-4 { grid-template-columns: 1fr; }
  .lp-nav-links a.lp-ancre { display: none; }
}
`

function Bouton({ to, href, children, variante = 'plein' }) {
  const style = variante === 'plein'
    ? { background: navy, color: '#fff', boxShadow: '0 4px 20px rgba(30,58,95,.3)' }
    : { background: 'transparent', color: navy, border: '1.5px solid #cbd5e1' }
  const commun = { textDecoration: 'none', fontWeight: 700, fontSize: 15, padding: '14px 26px', borderRadius: btnRadius, display: 'inline-block', ...style }
  if (href) return <a href={href} style={commun}>{children}</a>
  return <Link to={to} style={commun}>{children}</Link>
}

function Titre({ sur, children }) {
  return (
    <div style={{ textAlign: 'center', marginBottom: 44 }}>
      <div style={{ fontSize: 13, fontWeight: 700, color: accent, textTransform: 'uppercase', letterSpacing: '.1em', marginBottom: 12 }}>{sur}</div>
      <h2 style={{ fontSize: 'clamp(24px,3vw,36px)', fontWeight: 800, color: navy, letterSpacing: '-.02em', lineHeight: 1.15 }}>{children}</h2>
    </div>
  )
}

function Nav() {
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const h = () => setScrolled(window.scrollY > 20)
    window.addEventListener('scroll', h)
    return () => window.removeEventListener('scroll', h)
  }, [])
  return (
    <nav style={{ position: 'fixed', top: 0, left: 0, right: 0, zIndex: 1000, background: scrolled ? 'rgba(255,255,255,.96)' : 'rgba(255,255,255,.90)', backdropFilter: 'blur(12px)', borderBottom: scrolled ? '1px solid #e5e7eb' : '1px solid transparent', transition: 'background-color .25s ease, border-color .25s ease', paddingTop: 'env(safe-area-inset-top, 0px)' }}>
      <div className="lp-wrap" style={{ height: 64, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <Link to="/" style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ width: 32, height: 32, background: navy, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
              <path d="M9 2L3 5v4c0 3.5 2.5 6.7 6 7.5C12.5 15.7 15 12.5 15 9V5L9 2z" fill="none" stroke="white" strokeWidth="1.5" />
              <path d="M6.5 9l1.5 1.5L11.5 7" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <span style={{ fontWeight: 800, fontSize: 18, color: navy, letterSpacing: '-.02em' }}>Regul<span style={{ color: accent }}>AI</span></span>
        </Link>
        <div className="lp-nav-links">
          <a className="lp-ancre" href="#controles" style={{ textDecoration: 'none', color: '#374151', fontSize: 14, fontWeight: 500 }}>Ce qui est contrôlé</a>
          <a className="lp-ancre" href="#offre" style={{ textDecoration: 'none', color: '#374151', fontSize: 14, fontWeight: 500 }}>Tarifs</a>
          <Link to="/app" style={{ textDecoration: 'none', background: navy, color: '#fff', fontSize: 14, fontWeight: 600, padding: '8px 18px', borderRadius: btnRadius, whiteSpace: 'nowrap' }}
            onMouseEnter={e => e.target.style.background = navyLight}
            onMouseLeave={e => e.target.style.background = navy}>
            Contrôler un message
          </Link>
        </div>
      </div>
    </nav>
  )
}

// Résultat réel : l'email d'exemple « Email Black Friday d'une boutique en ligne »,
// analysé par le moteur le 14 octobre 2026. Fondements renvoyés par le référentiel.
function Apercu() {
  const points = [
    { niveau: 'Élevé', titre: '« SOLDES » employé pour le Black Friday, hors période légale', fondement: 'Art. L310-3 du Code de commerce' },
    { niveau: 'Moyen', titre: '« Jusqu’à -70 % » mis en avant sans aucun produit à ce niveau', fondement: 'Art. L121-3 du Code de la consommation' },
  ]
  return (
    <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 16, boxShadow: '0 24px 80px rgba(30,58,95,.10)', overflow: 'hidden', width: '100%' }}>
      <div style={{ background: '#f8fafc', borderBottom: '1px solid #e5e7eb', padding: '12px 16px', fontSize: 12, color: '#6b7280' }}>
        Exemple réel · email « ⚡ SOLDES BLACK FRIDAY : jusqu’à -70 % sur TOUT le site ! »
      </div>
      <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
        {points.map((s, i) => (
          <div key={i} style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, padding: '9px 11px' }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#b91c1c', textTransform: 'uppercase', letterSpacing: '.05em' }}>{s.niveau}</div>
            <div style={{ fontSize: 13, fontWeight: 600, color: '#7f1d1d', lineHeight: 1.35 }}>{s.titre}</div>
            <div style={{ fontSize: 11, color: '#991b1b', marginTop: 3 }}>{s.fondement}</div>
          </div>
        ))}
        <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 8, padding: '9px 11px', fontSize: 12, color: '#78350f', lineHeight: 1.45 }}>
          <strong>À vérifier :</strong> le prix barré de 129 € est-il le prix le plus bas pratiqué dans les 30 jours précédant la réduction ?
        </div>
        <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 8, padding: '10px 12px', fontSize: 12, color: '#14532d', lineHeight: 1.5 }}>
          <strong>Version corrigée :</strong> « ⚡ PROMOTIONS BLACK FRIDAY : jusqu’à -70 % sur une sélection d’articles ! … Offre valable 6 heures, dans la limite des stocks disponibles. »
        </div>
      </div>
    </div>
  )
}

function Hero() {
  return (
    <section style={{ paddingTop: 112, paddingBottom: 72, background: 'linear-gradient(160deg,#f8fafc 0%,#fff 60%)' }}>
      <div className="lp-wrap lp-hero">
        <div>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 20, padding: '4px 12px', fontSize: 12, fontWeight: 700, color: '#991b1b', marginBottom: 22 }}>
            <span style={{ width: 7, height: 7, borderRadius: '50%', background: red, display: 'inline-block' }} />
            Soldes d’hiver : à partir du mercredi 6 janvier 2027
          </div>
          <h1 style={{ fontSize: 'clamp(30px,4vw,50px)', fontWeight: 800, color: navy, lineHeight: 1.08, letterSpacing: '-.03em', marginBottom: 20 }}>
            Les campagnes de soldes de vos clients, <span style={{ color: accent }}>contrôlées avant l’envoi.</span>
          </h1>
          <p style={{ fontSize: 17, color: '#4b5563', lineHeight: 1.65, marginBottom: 30, maxWidth: 520 }}>
            Fêtes de fin d’année, soldes d’hiver, ventes privées : sur chaque email, SMS, bannière ou page, RegulAI relève les points que la DGCCRF regarde pendant les promotions, propose une version corrigée prête à envoyer, et produit un rapport de campagne daté, au nom de votre client et à votre logo.
          </p>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 18 }}>
            <Bouton to="/app">Contrôler un message — gratuit</Bouton>
            <Bouton href="#offre" variante="contour">Voir les tarifs</Bouton>
          </div>
          <div style={{ fontSize: 13, color: '#6b7280' }}>Sans inscription · Résultat en moins d’une minute</div>
        </div>
        <Apercu />
      </div>
    </section>
  )
}

function Controles() {
  const regles = [
    { chiffre: '« Soldes »', titre: 'réservé aux périodes légales', desc: 'Du 6 janvier au 2 février 2027 pour l’hiver. Avant, pour Noël ou les ventes privées, le mot expose à une amende pénale pouvant atteindre 75 000 € pour une société.' },
    { chiffre: '30 jours', titre: 'pour le prix barré', desc: 'Le prix de référence doit être le plus bas pratiqué dans les 30 jours précédant la réduction, et pouvoir être justifié. RegulAI vous pose la question pour chaque prix barré.' },
    { chiffre: 'Urgence', titre: 'et stock annoncés', desc: '« Plus que 6 heures », « dernières pièces » : une urgence ou une rareté fausse est une pratique trompeuse en toutes circonstances.' },
    { chiffre: 'Conditions', titre: 'de l’offre', desc: '« Jusqu’à -70 % », dates, produits concernés, désinscription : ce que le message doit dire clairement.' },
  ]
  return (
    <section id="controles" style={{ padding: '72px 0', background: '#f8fafc' }}>
      <div className="lp-wrap">
        <Titre sur="Ce qui est contrôlé">Ce que regarde la DGCCRF pendant les promotions</Titre>
        <div className="lp-grid-4">
          {regles.map((r, i) => (
            <div key={i} style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 14, padding: 22, minWidth: 0 }}>
              <div style={{ fontSize: 24, fontWeight: 800, color: navy }}>{r.chiffre}</div>
              <div style={{ fontSize: 13, fontWeight: 700, color: accent, marginBottom: 10 }}>{r.titre}</div>
              <p style={{ fontSize: 13, color: '#4b5563', lineHeight: 1.6 }}>{r.desc}</p>
            </div>
          ))}
        </div>
        <p style={{ textAlign: 'center', fontSize: 14, color: '#374151', marginTop: 28, lineHeight: 1.6 }}>
          Lors d’une campagne de contrôle du Black Friday, près d’<strong>un tiers des 1 000 établissements</strong> contrôlés présentaient des anomalies : fausses réductions, prix de référence gonflés, mentions trompeuses sur les stocks.
        </p>
        <p style={{ textAlign: 'center', fontSize: 12, color: '#6b7280', marginTop: 10, lineHeight: 1.6 }}>
          Sources :{' '}
          {SOURCES.map((s, i) => (
            <span key={s.href}>{i > 0 && ' · '}<a href={s.href} target="_blank" rel="noopener noreferrer" style={{ color: navy }}>{s.label}</a></span>
          ))}
        </p>
      </div>
    </section>
  )
}

function Agences() {
  const points = [
    { titre: 'Vous rédigez, votre client porte le risque', desc: 'C’est l’annonceur que la DGCCRF sanctionne. Le rapport montre que la campagne a été contrôlée avant l’envoi, et ce qui a été corrigé.' },
    { titre: 'Un rapport à votre nom', desc: 'Votre logo, le nom de votre client, la date, la version des règles appliquées : un document que vous remettez avec la campagne.' },
    { titre: 'Refacturable', desc: 'Un prix par campagne, que vous intégrez à votre devis. Pas d’abonnement à justifier en dehors des périodes de promotion.' },
  ]
  return (
    <section style={{ padding: '72px 0' }}>
      <div className="lp-wrap">
        <Titre sur="Pour les agences">Un contrôle que votre client voit, et qu’il paie</Titre>
        <div className="lp-grid-3">
          {points.map(c => (
            <div key={c.titre} style={{ border: '1px solid #e5e7eb', borderRadius: 14, padding: 24, minWidth: 0 }}>
              <h3 style={{ fontSize: 16, fontWeight: 700, color: navy, marginBottom: 10 }}>{c.titre}</h3>
              <p style={{ fontSize: 14, color: '#4b5563', lineHeight: 1.6 }}>{c.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

function Fonctionnement() {
  const etapes = [
    { n: 1, titre: 'Créez la campagne', desc: 'Un dossier par client, une campagne par opération. Collez chaque message : email, SMS, bannière, page, publication.' },
    { n: 2, titre: 'Corrigez avant l’envoi', desc: 'Pour chaque message : les points d’attention, leur fondement avec un lien vers le texte, les questions à poser à votre client, et une version corrigée.' },
    { n: 3, titre: 'Remettez le rapport', desc: 'Un rapport de campagne PDF, daté, au nom de votre client et à votre logo, avec la version corrigée de chaque message.' },
  ]
  return (
    <section style={{ padding: '72px 0', background: '#f8fafc' }}>
      <div className="lp-wrap">
        <Titre sur="Comment ça marche">Du brouillon au rapport de campagne</Titre>
        <div className="lp-grid-3">
          {etapes.map(e => (
            <div key={e.n} style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 14, padding: 24, minWidth: 0 }}>
              <div style={{ width: 36, height: 36, borderRadius: '50%', background: navy, color: '#fff', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 14 }}>{e.n}</div>
              <h3 style={{ fontSize: 16, fontWeight: 700, color: navy, marginBottom: 8 }}>{e.titre}</h3>
              <p style={{ fontSize: 14, color: '#4b5563', lineHeight: 1.6 }}>{e.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

function Offre() {
  const offres = [
    { nom: 'Un message', prix: '0 €', points: ['Un email, un SMS ou une page', 'Points d’attention et fondements', 'Version corrigée', 'Sans inscription'], cta: 'Contrôler maintenant', to: '/app', mis: false },
    { nom: 'Contrôle de campagne', prix: '190 € HT', sous: 'par campagne', points: ['Jusqu’à 10 messages d’une même opération', 'Version corrigée de chaque message', 'Rapport de campagne daté, à votre logo', 'Livré sous 24 h ouvrées'], cta: 'Commander', href: lienCommande, mis: true },
    { nom: 'Saison des promotions', prix: '490 € HT', sous: 'par client', points: ['Fêtes de fin d’année et soldes d’hiver', 'Jusqu’à 3 campagnes', 'Un rapport par campagne'], cta: 'Commander', href: lienCommande, mis: false },
  ]
  return (
    <section id="offre" style={{ padding: '72px 0' }}>
      <div className="lp-wrap">
        <Titre sur="Tarifs de lancement">Un prix par campagne, à intégrer à votre devis</Titre>
        <div className="lp-grid-3">
          {offres.map(o => {
            const lien = o.to ? <Link to={o.to} style={styleCta(o.mis)}>{o.cta}</Link> : <a href={o.href} style={styleCta(o.mis)}>{o.cta}</a>
            return (
              <div key={o.nom} style={{ background: o.mis ? navy : '#fff', border: o.mis ? `2px solid ${accent}` : '1px solid #e5e7eb', borderRadius: 18, padding: '26px 22px', minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                <div style={{ fontWeight: 800, fontSize: 16, color: o.mis ? '#fff' : navy, marginBottom: 6 }}>{o.nom}</div>
                <div style={{ marginBottom: 18 }}>
                  <span style={{ fontSize: 26, fontWeight: 800, color: o.mis ? '#fff' : navy }}>{o.prix}</span>
                  {o.sous && <span style={{ fontSize: 13, color: o.mis ? '#94a3b8' : '#9ca3af', marginLeft: 6 }}>{o.sous}</span>}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 22, flex: 1 }}>
                  {o.points.map(p => (
                    <div key={p} style={{ display: 'flex', gap: 8 }}>
                      <span style={{ color: accent, fontWeight: 700, flexShrink: 0 }}>✓</span>
                      <span style={{ fontSize: 13, color: o.mis ? '#cbd5e1' : '#4b5563', lineHeight: 1.45 }}>{p}</span>
                    </div>
                  ))}
                </div>
                {lien}
              </div>
            )
          })}
        </div>
        <p style={{ textAlign: 'center', fontSize: 13, color: '#6b7280', marginTop: 20 }}>
          Facturation par virement. Prix de lancement pour la saison 2026-2027.
          {CONTACT && <> · Commande : <span style={{ userSelect: 'all', fontWeight: 600, color: navy }}>{CONTACT}</span></>}
        </p>
      </div>
    </section>
  )
}

function styleCta(mis) {
  return { textDecoration: 'none', display: 'block', textAlign: 'center', background: mis ? accent : 'transparent', color: mis ? '#fff' : navy, border: mis ? 'none' : `1.5px solid ${navy}`, fontWeight: 700, fontSize: 14, padding: '11px 0', borderRadius: btnRadius }
}

function Limites() {
  const limites = [
    { titre: 'Chaque point renvoie à un texte', desc: 'Le moteur ne cite que des fondements d’une liste fermée, avec leur lien. Il ne peut pas inventer un article de loi.' },
    { titre: 'Ce que le texte ne montre pas, on le demande', desc: 'Un prix barré ne dit pas quel était le prix des 30 derniers jours. RegulAI pose la question à votre client au lieu de conclure.' },
    { titre: 'Un outil de contrôle, pas un avis juridique', desc: 'Le rapport recense des points d’attention et propose une version corrigée. Pour une situation particulière, consultez un avocat.' },
  ]
  return (
    <section style={{ padding: '64px 0', background: '#f8fafc' }}>
      <div className="lp-wrap">
        <Titre sur="En toute transparence">Ce que fait RegulAI, et ce qu’il ne fait pas</Titre>
        <div className="lp-grid-3">
          {limites.map(l => (
            <div key={l.titre} style={{ minWidth: 0 }}>
              <h3 style={{ fontSize: 15, fontWeight: 700, color: navy, marginBottom: 8 }}>{l.titre}</h3>
              <p style={{ fontSize: 14, color: '#4b5563', lineHeight: 1.6 }}>{l.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

function FAQ() {
  const [open, setOpen] = useState(null)
  const faqs = [
    { q: 'Pourquoi ne pas simplement demander à ChatGPT ?', a: 'Un assistant généraliste peut citer des articles qui n’existent pas, et ne produit ni rapport daté ni trace de contrôle au nom de votre client. RegulAI s’appuie sur une liste fermée de fondements et garde l’historique de chaque contrôle.' },
    { q: 'Quand peut-on employer le mot « soldes » ?', a: 'Seulement pendant les périodes légales : pour l’hiver 2027, du mercredi 6 janvier au mardi 2 février (dates calculées selon la règle en vigueur, à confirmer par l’arrêté). Pour le Black Friday, Noël ou une vente privée, parlez de « promotions » ou de « réductions ».' },
    { q: 'Que faire pour les prix barrés ?', a: 'Le prix barré doit être le prix le plus bas pratiqué dans les 30 jours précédant la réduction. RegulAI ne voit pas votre historique de prix : il pose la question pour chaque prix barré, à transmettre à votre client.' },
    { q: 'Puis-je faire les contrôles moi-même ?', a: 'Oui. L’outil est en accès libre pour un message à la fois. Le contrôle de campagne ajoute le regroupement des messages et le rapport de campagne à votre logo.' },
    { q: 'Mes campagnes ne sont pas encore publiées : que deviennent les textes ?', a: 'Ils sont conservés dans votre historique pour produire le rapport, et ne sont accessibles qu’à votre compte. Ils sont analysés par un modèle d’IA (Anthropic), qui ne les utilise pas pour s’entraîner. Ils n’ont pas besoin de contenir de données personnelles.' },
  ]
  return (
    <section style={{ padding: '72px 0' }}>
      <div className="lp-wrap" style={{ maxWidth: 760 }}>
        <Titre sur="Questions fréquentes">Ce qu’on nous demande</Titre>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {faqs.map((f, i) => (
            <div key={i} style={{ border: '1px solid #e5e7eb', borderRadius: 12, overflow: 'hidden' }}>
              <button onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i} aria-controls={`faq-${i}`}
                style={{ width: '100%', textAlign: 'left', padding: '16px 18px', background: open === i ? '#f8fafc' : '#fff', border: 'none', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
                <span style={{ fontWeight: 700, fontSize: 14, color: navy }}>{f.q}</span>
                <span aria-hidden="true" style={{ fontSize: 18, color: '#9ca3af', transform: open === i ? 'rotate(45deg)' : 'none', transition: 'transform .25s', flexShrink: 0 }}>+</span>
              </button>
              {open === i && <div id={`faq-${i}`} style={{ padding: '0 18px 16px', fontSize: 14, color: '#4b5563', lineHeight: 1.7 }}>{f.a}</div>}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

function FinalCTA() {
  return (
    <section style={{ background: navy, padding: '72px 0', textAlign: 'center' }}>
      <div className="lp-wrap" style={{ maxWidth: 680 }}>
        <h2 style={{ fontSize: 'clamp(26px,4vw,42px)', fontWeight: 800, color: '#fff', letterSpacing: '-.02em', lineHeight: 1.12, marginBottom: 18 }}>
          Votre prochaine campagne de promotion passerait-elle un contrôle ?
        </h2>
        <p style={{ fontSize: 16, color: '#94a3b8', marginBottom: 32, lineHeight: 1.6 }}>
          Collez-le : vous aurez les points d’attention et une version corrigée en moins d’une minute.
        </p>
        <Link to="/app" style={{ textDecoration: 'none', background: '#fff', color: navy, fontWeight: 800, fontSize: 16, padding: '16px 34px', borderRadius: btnRadius, display: 'inline-block' }}>
          Contrôler un message
        </Link>
      </div>
    </section>
  )
}

function Footer() {
  return (
    <footer style={{ background: '#0f1e2e', padding: '32px 0', color: '#94a3b8' }}>
      <div className="lp-wrap" style={{ textAlign: 'center', fontSize: 12, lineHeight: 1.7 }}>
        <div style={{ display: 'flex', gap: 18, justifyContent: 'center', flexWrap: 'wrap', marginBottom: 10 }}>
          <Link to="/mentions-legales" style={{ color: '#cbd5e1' }}>Mentions légales</Link>
          <Link to="/confidentialite" style={{ color: '#cbd5e1' }}>Confidentialité</Link>
        </div>
        © 2026 <span translate="no">RegulAI</span>. RegulAI n’est pas un cabinet d’avocats et ne fournit pas de conseil juridique.
        Les rapports signalent des points d’attention à partir des textes fournis.
      </div>
    </footer>
  )
}

export default function Landing() {
  return (
    <div className="lp-root" style={{ fontFamily: "'Inter', sans-serif", background: '#fff', overflowX: 'hidden' }}>
      <style>{CSS}</style>
      <Nav />
      <Hero />
      <Controles />
      <Agences />
      <Fonctionnement />
      <Offre />
      <Limites />
      <FAQ />
      <FinalCTA />
      <Footer />
    </div>
  )
}
