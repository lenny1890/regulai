import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { api } from '../api'
import Header from '../components/Header'
import VerdictBadge from '../components/VerdictBadge'
import { generateReportPDF, resultatDepuisLigne } from '../lib/generatePDF'

// Page Dossiers : une agence publie pour plusieurs clients. Chaque dossier
// regroupe les analyses d'un client, et chaque analyse se télécharge comme un
// rapport de contrôle daté, au nom du client et à l'identité de l'agence.

const LOGO_MAX_OCTETS = 150 * 1024  // même plafond que l'API

const CANAUX = {
  email: 'Email', sms: 'SMS', push: 'Notification', script: 'Script d’appel', social: 'Réseaux sociaux',
  influenceur: 'Influenceur', landing: 'Landing page', publicite: 'Publicité',
  formulaire: 'Formulaire', autre: 'Autre',
}

// Statut du dossier de diligence d'une campagne, tel que renvoyé par la liste des analyses.
const DILIGENCE = {
  a_completer: { libelle: 'À compléter',       cls: 'bg-amber-100 text-amber-700' },
  incomplet:   { libelle: 'Pièces manquantes', cls: 'bg-red-100 text-red-700' },
  complet:     { libelle: 'Dossier complet',   cls: 'bg-emerald-100 text-emerald-700' },
}

// L'API ne renvoie jamais plus de 50 analyses par requête.
const LIMITE_ANALYSES = 50

function dateCourte(d) {
  return d ? new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : ''
}

async function lireJson(res) {
  return res.json().catch(() => ({}))
}

// ── Identité de l'agence ──────────────────────────────────────────────────────
function MonAgence({ agence, onChange }) {
  const [nom, setNom] = useState(agence?.nom ?? '')
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState('')
  const fichierRef = useRef(null)
  const demo = Boolean(agence?.demo)

  useEffect(() => { setNom(agence?.nom ?? '') }, [agence?.nom])

  // Un toast disparaît vite : l'échec reste aussi écrit sous les champs.
  function echec(message) {
    setErreur(message)
    toast.error(message)
  }

  async function enregistrer(champs) {
    setEnCours(true)
    setErreur('')
    try {
      const r = await api.updateAgence(champs)
      const d = await lireJson(r)
      if (!r.ok) { echec(d.error || "Impossible d'enregistrer"); return }
      onChange(d)
      toast.success('Identité de l’agence enregistrée')
    } catch {
      echec('Connexion au service impossible')
    } finally {
      setEnCours(false)
    }
  }

  function choisirLogo(e) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    setErreur('')
    // Contrôle côté navigateur pour un message immédiat ; l'API revérifie le
    // contenu du fichier, octet par octet.
    if (!['image/png', 'image/jpeg'].includes(f.type)) {
      echec('Le logo doit être une image PNG ou JPEG')
      return
    }
    if (f.size > LOGO_MAX_OCTETS) {
      echec('Logo trop lourd : 150 Ko maximum')
      return
    }
    const lecteur = new FileReader()
    lecteur.onload = () => enregistrer({ logo: lecteur.result })
    lecteur.onerror = () => echec('Impossible de lire ce fichier')
    lecteur.readAsDataURL(f)
  }

  return (
    <section className="bg-surface border border-border rounded-xl p-5 shadow-sm">
      <h2 className="text-sm font-bold text-text">Votre agence</h2>
      <p className="text-xs text-muted mt-1 mb-4">
        Le nom et le logo apparaissent en tête de chaque rapport de contrôle que vous remettez à vos clients.
      </p>

      {demo && (
        <p className="text-xs rounded-lg px-3 py-2 mb-4 bg-amber-50 text-amber-800 border border-amber-200">
          Compte de démonstration partagé : le nom et le logo sont verrouillés pour que chaque visiteur voie la même chose.
          Avec votre propre compte, ce sont les vôtres qui figureront sur les rapports.
        </p>
      )}

      <div className="flex flex-col sm:flex-row gap-4 sm:items-center">
        <div className="w-24 h-16 rounded-lg border border-border bg-page-bg flex items-center justify-center overflow-hidden flex-shrink-0">
          {agence?.logo
            ? <img src={agence.logo} alt="Logo de l’agence" className="max-w-full max-h-full object-contain" />
            : <span className="text-[11px] text-faint">Pas de logo</span>}
        </div>

        <div className="flex-1 min-w-0 flex flex-col gap-2">
          <div className="flex gap-2 flex-wrap">
            <input
              value={nom} maxLength={80} disabled={demo || enCours}
              onChange={e => setNom(e.target.value)}
              placeholder="Nom de l’agence"
              aria-label="Nom de l’agence"
              className="flex-1 min-w-0 text-sm px-3 py-2 rounded-lg border border-border bg-surface text-text disabled:opacity-60"
            />
            <button
              onClick={() => enregistrer({ nom: nom.trim() || null })}
              disabled={demo || enCours || nom.trim() === (agence?.nom ?? '')}
              className="text-sm font-semibold px-3 py-2 rounded-lg text-white bg-primary disabled:opacity-40"
            >
              Enregistrer
            </button>
          </div>
          <div className="flex gap-3 flex-wrap">
            <input ref={fichierRef} type="file" accept="image/png,image/jpeg" className="hidden" onChange={choisirLogo} />
            <button onClick={() => fichierRef.current?.click()} disabled={demo || enCours}
              className="text-xs font-semibold text-primary disabled:opacity-40">
              {agence?.logo ? 'Changer le logo' : 'Ajouter un logo'}
            </button>
            {agence?.logo && (
              <button onClick={() => enregistrer({ logo: null })} disabled={demo || enCours}
                className="text-xs text-muted disabled:opacity-40">
                Retirer le logo
              </button>
            )}
            <span className="text-[11px] text-faint">PNG ou JPEG, 150 Ko maximum</span>
          </div>
          {erreur && <p role="alert" className="text-xs text-red-700">{erreur}</p>}
        </div>
      </div>
    </section>
  )
}

// ── Un dossier ────────────────────────────────────────────────────────────────
function Dossier({ dossier, agence, lectureSeule, ouvertParDefaut, onRenomme, onSupprime }) {
  const [ouvert, setOuvert] = useState(ouvertParDefaut)
  const [analyses, setAnalyses] = useState(null)
  const [erreurAnalyses, setErreurAnalyses] = useState('')
  const [renommage, setRenommage] = useState(false)
  const [nom, setNom] = useState(dossier.nom)
  const [telechargement, setTelechargement] = useState(null)
  const [campagnes, setCampagnes] = useState(null)
  const [erreurCampagnes, setErreurCampagnes] = useState('')

  // Chargement à l'ouverture. Un échec n'est jamais mémorisé : `analyses` reste à
  // null, donc rouvrir le dossier ou cliquer sur « Réessayer » refait la requête.
  useEffect(() => {
    if (!ouvert || analyses !== null || erreurAnalyses) return
    let annule = false
    api.getAnalyses(dossier.id)
      .then(async r => {
        if (!r.ok) throw new Error((await lireJson(r)).error || 'Les analyses de ce dossier n’ont pas pu être chargées.')
        return r.json()
      })
      .then(liste => { if (!annule) setAnalyses(Array.isArray(liste) ? liste : []) })
      .catch(e => {
        if (annule) return
        setErreurAnalyses(e instanceof TypeError ? 'La connexion au service a échoué.' : e.message)
      })
    return () => { annule = true }
  }, [ouvert, analyses, erreurAnalyses, dossier.id])

  // Campagnes du dossier, chargées à l'ouverture comme les analyses (échec jamais mémorisé).
  useEffect(() => {
    if (!ouvert || campagnes !== null || erreurCampagnes) return
    let annule = false
    api.getCampagnes(dossier.id)
      .then(async r => {
        if (!r.ok) throw new Error((await lireJson(r)).error || 'Les campagnes de ce dossier n’ont pas pu être chargées.')
        return r.json()
      })
      .then(liste => { if (!annule) setCampagnes(Array.isArray(liste) ? liste : []) })
      .catch(e => {
        if (annule) return
        setErreurCampagnes(e instanceof TypeError ? 'La connexion au service a échoué.' : e.message)
      })
    return () => { annule = true }
  }, [ouvert, campagnes, erreurCampagnes, dossier.id])

  function basculer() {
    setOuvert(o => !o)
    setErreurAnalyses('')
    setErreurCampagnes('')
  }

  async function renommer() {
    const n = nom.trim()
    if (!n || n === dossier.nom) { setRenommage(false); setNom(dossier.nom); return }
    try {
      const r = await api.renameClient(dossier.id, n)
      const d = await lireJson(r)
      if (!r.ok) { toast.error(d.error || 'Impossible de renommer'); return }
      onRenomme(d)
      setRenommage(false)
    } catch {
      toast.error('Connexion au service impossible')
    }
  }

  async function supprimer() {
    const ok = window.confirm(
      `Supprimer le dossier « ${dossier.nom} » ?\n\nSes analyses sont conservées : elles redeviennent « sans dossier ».`
    )
    if (!ok) return
    try {
      const r = await api.deleteClient(dossier.id)
      if (!r.ok) { toast.error((await lireJson(r)).error || 'Impossible de supprimer'); return }
      onSupprime(dossier.id)
      toast.success('Dossier supprimé, analyses conservées')
    } catch {
      toast.error('Connexion au service impossible')
    }
  }

  async function telechargerRapport(id) {
    setTelechargement(id)
    try {
      const r = await api.getAnalysis(id)
      if (!r.ok) { toast.error('Analyse introuvable'); return }
      const ligne = await r.json()
      generateReportPDF(resultatDepuisLigne(ligne), ligne.input_text ?? '', {
        agence, client: ligne.client_nom, reference: ligne.id, date: ligne.created_at,
      })
    } catch {
      toast.error('Impossible de générer le rapport')
    } finally {
      setTelechargement(null)
    }
  }

  return (
    <li className="bg-surface border border-border rounded-xl overflow-hidden">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
        <button onClick={basculer} aria-expanded={ouvert}
          className="flex-1 min-w-[12rem] flex items-center gap-3 text-left">
          <span className={`text-faint text-xs transition-transform ${ouvert ? 'rotate-90' : ''}`}>▶</span>
          {renommage ? null : (
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-text truncate">{dossier.nom}</span>
              <span className="block text-xs text-muted">
                {dossier.nb_analyses === 0
                  ? 'Aucune analyse'
                  : `${dossier.nb_analyses} analyse${dossier.nb_analyses > 1 ? 's' : ''} · dernière le ${dateCourte(dossier.derniere_analyse)}`}
              </span>
            </span>
          )}
        </button>
        {renommage ? (
          <div className="flex-1 flex gap-2 min-w-0">
            <input autoFocus value={nom} maxLength={80} aria-label="Nouveau nom du dossier"
              onChange={e => setNom(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') renommer(); if (e.key === 'Escape') { setRenommage(false); setNom(dossier.nom) } }}
              className="flex-1 min-w-0 text-sm px-2 py-1 rounded-md border border-border bg-surface text-text" />
            <button onClick={renommer} className="text-xs font-semibold text-primary">OK</button>
          </div>
        ) : (
          <div className="flex items-center gap-3 flex-shrink-0">
            <Link to={`/app?dossier=${dossier.id}`} className="text-xs font-semibold text-primary whitespace-nowrap">
              Nouvelle analyse
            </Link>
            {/* Compte de démonstration : le serveur refuse ces écritures (403). */}
            {!lectureSeule && (
              <>
                <button onClick={() => setRenommage(true)} className="text-xs text-muted">Renommer</button>
                <button onClick={supprimer} className="text-xs text-muted hover:text-red-600">Supprimer</button>
              </>
            )}
          </div>
        )}
      </div>

      {ouvert && (
        <div className="border-t border-border bg-page-bg px-4 py-3 flex flex-col gap-3">
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Campagnes</p>
              {/* Caché tant que l'identité du compte est inconnue : le compte de démonstration ne crée pas de campagne. */}
              {agence && !lectureSeule && (
                <Link to={`/app?dossier=${dossier.id}&campagne=nouvelle`} className="text-xs font-semibold text-primary whitespace-nowrap">
                  Nouvelle campagne
                </Link>
              )}
            </div>
            {erreurCampagnes ? (
              <div role="alert" className="flex items-center gap-3 flex-wrap">
                <p className="text-xs text-red-700">{erreurCampagnes}</p>
                <button onClick={() => setErreurCampagnes('')} className="text-xs font-semibold text-primary">Réessayer</button>
              </div>
            ) : campagnes === null ? (
              <p className="text-xs text-muted">Chargement…</p>
            ) : campagnes.length === 0 ? (
              <p className="text-xs text-muted">Aucune campagne. Regroupez les messages d’une même opération pour obtenir un seul rapport.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {campagnes.map(c => {
                  return (
                    <li key={c.id}>
                      <Link to={`/campagnes/${c.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 bg-surface border border-border rounded-lg px-3 py-2 hover:border-primary">
                        <span className="flex-1 min-w-[10rem] text-xs font-semibold text-text truncate">{c.nom}</span>
                        <span className="text-[11px] text-muted whitespace-nowrap">
                          {c.nb_messages} message{c.nb_messages > 1 ? 's' : ''}
                        </span>
                        {c.pire_verdict && <VerdictBadge verdict={c.pire_verdict} title="Message le plus exposé" className="text-[11px]" />}
                      </Link>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Analyses</p>
          <div>
          {erreurAnalyses ? (
            <div role="alert" className="flex items-center gap-3 flex-wrap">
              <p className="text-xs text-red-700">{erreurAnalyses}</p>
              <button onClick={() => setErreurAnalyses('')} className="text-xs font-semibold text-primary">Réessayer</button>
            </div>
          ) : analyses === null ? (
            <p className="text-xs text-muted">Chargement…</p>
          ) : analyses.length === 0 ? (
            <p className="text-xs text-muted">
              Aucune analyse dans ce dossier.{' '}
              <Link to={`/app?dossier=${dossier.id}`} className="text-primary font-semibold">Lancer la première</Link>
            </p>
          ) : (
            <>
              <ul className="flex flex-col gap-2">
                {analyses.map(a => {
                  const dil = DILIGENCE[a.diligence_statut]
                  return (
                    <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 bg-surface border border-border rounded-lg px-3 py-2">
                      <VerdictBadge analyse={a} className="flex-shrink-0" />
                      <span className="flex-1 min-w-[10rem]">
                        <span className="block text-xs text-text truncate">{a.headline || 'Analyse'}</span>
                        <span className="block text-[11px] text-faint">{CANAUX[a.channel] ?? a.channel} · {dateCourte(a.created_at)}</span>
                      </span>
                      <span className="flex items-center gap-3 flex-wrap">
                        {dil ? (
                          <Link to={`/diligence/${a.id}`} title="Ouvrir le dossier de diligence"
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded-md whitespace-nowrap ${dil.cls}`}>
                            {dil.libelle}
                          </Link>
                        ) : a.channel !== 'formulaire' && (
                          <Link to={`/diligence/${a.id}`} className="text-xs font-semibold text-primary whitespace-nowrap">
                            Constituer le dossier
                          </Link>
                        )}
                        <button onClick={() => telechargerRapport(a.id)} disabled={telechargement === a.id}
                          className="text-xs font-semibold text-primary whitespace-nowrap disabled:opacity-50">
                          {telechargement === a.id ? 'Génération…' : 'Rapport PDF'}
                        </button>
                      </span>
                    </li>
                  )
                })}
              </ul>
              {analyses.length >= LIMITE_ANALYSES && (
                <p className="text-[11px] text-muted mt-2">{LIMITE_ANALYSES} analyses les plus récentes affichées</p>
              )}
            </>
          )}
          </div>
        </div>
      )}
    </li>
  )
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function Dossiers() {
  const [dossiers, setDossiers] = useState(null)
  const [erreurDossiers, setErreurDossiers] = useState('')
  const [tentativeDossiers, setTentativeDossiers] = useState(0)
  const [agence, setAgence] = useState(null)
  const [erreurAgence, setErreurAgence] = useState('')
  const [tentativeAgence, setTentativeAgence] = useState(0)
  const [nouveau, setNouveau] = useState('')
  const [creation, setCreation] = useState(false)
  // Lien « Retour au dossier » depuis la page d'une campagne : ?dossier=<id>
  const [searchParams] = useSearchParams()
  const dossierAOuvrir = searchParams.get('dossier')

  // Aucun échec n'est mémorisé : `dossiers` reste à null tant que la requête
  // n'a pas réussi, et « Réessayer » relance les deux chargements.
  useEffect(() => {
    let annule = false
    api.getClients()
      .then(async r => {
        if (!r.ok) throw new Error((await lireJson(r)).error || 'Les dossiers n’ont pas pu être chargés.')
        return r.json()
      })
      .then(l => { if (!annule) setDossiers(Array.isArray(l) ? l : []) })
      .catch(e => {
        if (annule) return
        setErreurDossiers(e instanceof TypeError ? 'La connexion au service a échoué.' : e.message)
      })
    return () => { annule = true }
  }, [tentativeDossiers])

  useEffect(() => {
    let annule = false
    api.getAgence()
      .then(async r => {
        if (!r.ok) throw new Error((await lireJson(r)).error || 'L’identité de l’agence n’a pas pu être chargée.')
        return r.json()
      })
      .then(a => { if (!annule) setAgence(a) })
      .catch(e => {
        if (annule) return
        setErreurAgence(e instanceof TypeError ? 'La connexion au service a échoué.' : e.message)
      })
    return () => { annule = true }
  }, [tentativeAgence])

  // Le compte de démonstration est partagé : le serveur refuse d'y créer, renommer
  // ou supprimer un dossier. Tant que l'on ne sait pas, on n'affiche pas ces actions ;
  // si l'identité n'a pas pu être chargée, on les garde (le serveur tranchera).
  const lectureSeule = Boolean(agence?.demo)
  const actionsDossier = agence ? !agence.demo : Boolean(erreurAgence)

  async function creer(e) {
    e.preventDefault()
    const nom = nouveau.trim()
    if (!nom) return
    setCreation(true)
    try {
      const r = await api.createClient(nom)
      const d = await lireJson(r)
      if (!r.ok) { toast.error(d.error || 'Impossible de créer le dossier'); return }
      setDossiers(l => [...(l ?? []), d].sort((a, b) => a.nom.localeCompare(b.nom, 'fr')))
      setNouveau('')
    } catch {
      toast.error('Connexion au service impossible')
    } finally {
      setCreation(false)
    }
  }

  return (
    <div className="min-h-screen bg-page-bg">
      <Header />
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8 flex flex-col gap-6">
        <div>
          <h1 className="text-xl font-bold text-text">Dossiers clients</h1>
          <p className="text-sm text-muted mt-1">
            Rangez chaque contrôle dans le dossier du client concerné. Chaque analyse se télécharge comme
            un rapport daté, à son nom, que vous pouvez lui remettre ou archiver.
          </p>
        </div>

        {agence ? (
          <MonAgence agence={agence} onChange={setAgence} />
        ) : erreurAgence ? (
          <section role="alert" className="bg-surface border border-red-200 rounded-xl p-5">
            <p className="text-sm font-bold text-text">Votre agence</p>
            <p className="text-xs text-red-700 mt-1">{erreurAgence}</p>
            <button onClick={() => { setErreurAgence(''); setTentativeAgence(n => n + 1) }}
              className="mt-3 text-xs font-semibold px-3 py-1.5 rounded-lg text-white bg-primary">
              Réessayer
            </button>
          </section>
        ) : (
          <p className="text-sm text-muted">Chargement de l’identité de l’agence…</p>
        )}

        <section className="flex flex-col gap-3">
          {actionsDossier && (
            <form onSubmit={creer} className="flex gap-2">
              <input value={nouveau} onChange={e => setNouveau(e.target.value)} maxLength={80}
                placeholder="Nom d’un nouveau client" aria-label="Nom d’un nouveau client"
                className="flex-1 min-w-0 text-sm px-3 py-2 rounded-lg border border-border bg-surface text-text" />
              <button type="submit" disabled={!nouveau.trim() || creation}
                className="text-sm font-semibold px-4 py-2 rounded-lg text-white bg-primary disabled:opacity-40 whitespace-nowrap">
                {creation ? 'Création…' : 'Créer le dossier'}
              </button>
            </form>
          )}

          {erreurDossiers ? (
            <div role="alert" className="bg-surface border border-red-200 rounded-xl px-5 py-4">
              <p className="text-sm font-bold text-text">Les dossiers n’ont pas pu être chargés</p>
              <p className="text-xs text-muted mt-1">{erreurDossiers}</p>
              <button onClick={() => { setErreurDossiers(''); setTentativeDossiers(n => n + 1) }}
                className="mt-3 text-xs font-semibold px-3 py-1.5 rounded-lg text-white bg-primary">
                Réessayer
              </button>
            </div>
          ) : dossiers === null ? (
            <p className="text-sm text-muted">Chargement des dossiers…</p>
          ) : dossiers.length === 0 ? (
            <div className="bg-surface border border-dashed border-border rounded-xl px-5 py-8 text-center">
              <p className="text-sm font-semibold text-text">Aucun dossier pour l’instant</p>
              <p className="text-xs text-muted mt-1">
                {lectureSeule
                  ? 'Le compte de démonstration ne permet pas de créer de dossier. Avec votre propre compte, vos analyses y seront rangées.'
                  : 'Créez un dossier par client : vos analyses y seront rangées et vos rapports porteront son nom.'}
              </p>
            </div>
          ) : (
            <ul className="flex flex-col gap-2">
              {dossiers.map(d => (
                <Dossier key={d.id} dossier={d} agence={agence} lectureSeule={lectureSeule}
                  ouvertParDefaut={d.id === dossierAOuvrir}
                  onRenomme={maj => setDossiers(l => l.map(x => (x.id === maj.id ? { ...x, ...maj } : x)))}
                  onSupprime={id => setDossiers(l => l.filter(x => x.id !== id))} />
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  )
}
