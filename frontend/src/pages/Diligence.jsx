import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { api } from '../api'
import Header from '../components/Header'
import { certitudeMention, lienSourceSur } from '../lib/glossaire'
import { generateReportPDF, resultatDepuisLigne } from '../lib/generatePDF'

// Dossier de diligence d'une campagne. L'agence déclare, pièce par pièce, ce que
// son client lui a remis : RegulAI ne reçoit aucun document. Le but est de montrer
// que l'agence a fait sa propre diligence (elle a demandé les pièces, alerté son
// client, noté sa décision), jamais d'attester de la validité d'un accord.

const AVERTISSEMENT =
  "RegulAI vérifie que le dossier est complet au regard de sa grille et repère des signaux d'alerte. " +
  "La validité du consentement relève de l'appréciation du responsable du traitement, de l'administration compétente (CNIL, DGCCRF) ou du juge. " +
  'Les statuts sont déclarés par l’utilisateur.'

const MESSAGE_DEMO = 'Démonstration : le dossier est calculé mais pas enregistré'

const CANAUX = {
  email: 'Email', sms: 'SMS', push: 'Notification', script: 'Script d’appel', social: 'Réseaux sociaux',
  influenceur: 'Influenceur', landing: 'Landing page', publicite: 'Publicité',
  formulaire: 'Formulaire', autre: 'Autre',
}

const STATUTS_PIECE = [
  { cle: 'fourni', libelle: 'Fourni', actif: 'border-emerald-500 bg-emerald-50 text-emerald-800' },
  { cle: 'manquant', libelle: 'Manquant', actif: 'border-red-400 bg-red-50 text-red-800' },
  { cle: 'sans_objet', libelle: 'Sans objet', actif: 'border-border-strong bg-page-bg text-text' },
]

const STYLE_STATUT = {
  complet: 'bg-emerald-50 border-emerald-200 text-emerald-900',
  incomplet: 'bg-red-50 border-red-200 text-red-900',
  a_completer: 'bg-amber-50 border-amber-200 text-amber-900',
}

const TYPE_ALERTE = {
  piece_manquante: { titre: 'Pièce essentielle manquante', cls: 'bg-red-50 border-red-200', badge: 'bg-red-100 text-red-700' },
  formulaire: { titre: 'Signal du formulaire de collecte', cls: 'bg-amber-50 border-amber-200', badge: 'bg-amber-100 text-amber-800' },
}

const DELAI_EVALUATION_MS = 600
const LIMITE_ANALYSES = 50  // l'API ne renvoie jamais plus de 50 analyses

function dateCourte(d) {
  return d ? new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : ''
}

function dateLongue(d) {
  return d ? new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : ''
}

async function lireJson(res) {
  return res.json().catch(() => ({}))
}

// Les réponses telles que le formulaire les garde : { [pieceId]: { statut, ou } }.
function reponsesDepuisServeur(brutes) {
  let r = brutes
  if (typeof r === 'string') { try { r = JSON.parse(r) } catch { r = {} } }
  const propres = {}
  for (const [id, v] of Object.entries(r && typeof r === 'object' ? r : {})) {
    if (v?.statut) propres[id] = { statut: v.statut, ou: typeof v.ou === 'string' ? v.ou : '' }
  }
  return propres
}

// Ce qui part vers l'API : seules les pièces du segment ayant un statut.
function reponsesPourEnvoi(segment, reponses) {
  const out = {}
  for (const p of segment?.pieces ?? []) {
    const r = reponses[p.id]
    if (r?.statut) out[p.id] = { statut: r.statut, ou: (r.ou ?? '').trim() }
  }
  return out
}

// Brouillon du message à envoyer au client. Rédigé côté navigateur : RegulAI
// n'envoie rien, c'est l'agence qui relit, adapte et envoie depuis sa messagerie.
function construireMessage({ analyse, segment, evaluation, agence }) {
  const manquantes = (evaluation?.manquantes ?? [])
    .map(id => segment?.pieces.find(p => p.id === id))
    .filter(Boolean)
  const signaux = (evaluation?.alertes ?? []).filter(a => a.type === 'formulaire')
  const campagne = analyse.headline || 'prospection'
  const canal = (CANAUX[analyse.channel] ?? analyse.channel ?? '').toLowerCase()

  const lignes = [
    'Bonjour,',
    '',
    `Dans le cadre de la préparation de votre campagne « ${campagne} »${canal ? ` (${canal})` : ''}, nous constituons le dossier de diligence relatif aux destinataires visés : ${segment?.libelle?.toLowerCase() ?? 'destinataires de la campagne'}.`,
    '',
  ]
  if (manquantes.length > 0) {
    lignes.push('À ce jour, les pièces suivantes ne nous ont pas été communiquées :', '')
    for (const p of manquantes) lignes.push(`- ${p.libelle}`, `  ${p.si_manquant}`)
    lignes.push('')
  }
  if (signaux.length > 0) {
    lignes.push('Par ailleurs, l’analyse du formulaire de collecte rattaché relève les signaux d’alerte suivants :', '')
    for (const s of signaux) lignes.push(`- ${s.message}`)
    lignes.push('')
  }
  lignes.push(
    'Nous vous remercions de nous transmettre ces éléments dans les meilleurs délais, ou de nous confirmer par écrit votre décision de maintenir l’envoi en l’état, en connaissance de ces points.',
    'En l’absence de réponse, nous vous recommandons de suspendre l’envoi de la campagne.',
    '',
    'Il vous appartient, en tant que responsable du traitement, d’apprécier la validité des accords recueillis auprès des destinataires.',
    '',
    'Nous restons à votre disposition pour en échanger.',
    '',
    'Bien cordialement,',
  )
  if (agence?.nom) lignes.push(agence.nom)

  return {
    objet: `Campagne « ${campagne} » : pièces à nous transmettre avant diffusion`,
    corps: lignes.join('\n'),
  }
}

// ── Petits éléments ───────────────────────────────────────────────────────────
function Retour({ retour }) {
  if (!retour) return null
  return (
    <p role={retour.type === 'erreur' ? 'alert' : 'status'}
      className={`text-xs ${retour.type === 'erreur' ? 'text-red-700' : 'text-emerald-700'}`}>
      {retour.texte}
    </p>
  )
}

function ChoixStatut({ nom, option, courant, desactive, onChange }) {
  const actif = courant === option.cle
  return (
    <label title={desactive ? 'Pièce essentielle : elle ne peut pas être sans objet' : undefined}
      className={desactive ? 'cursor-not-allowed' : 'cursor-pointer'}>
      <input type="radio" name={nom} value={option.cle} checked={actif} disabled={desactive}
        onChange={() => onChange(option.cle)} className="peer sr-only" />
      <span className={`block px-3 py-1.5 rounded-lg border text-xs font-semibold peer-focus-visible:ring-2 peer-focus-visible:ring-primary peer-disabled:opacity-40 ${
        actif ? option.actif : 'border-border bg-surface text-muted'
      }`}>
        {option.libelle}
      </span>
    </label>
  )
}

function Fondement({ fondement }) {
  if (!fondement) return null
  const lien = lienSourceSur(fondement.source_url)
  const incertain = fondement.certitude === 'a_verifier'
  return (
    <p className="text-[11px] text-muted leading-relaxed break-words">
      Fondement :{' '}
      {lien
        ? <a href={lien} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2">{fondement.citation}</a>
        : fondement.citation}
      {incertain && (
        <span title={certitudeMention('a_verifier')?.aide}
          className="ml-2 align-middle text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 whitespace-nowrap">
          à vérifier
        </span>
      )}
    </p>
  )
}

function PieceLigne({ piece, reponse, onChange }) {
  const statut = reponse?.statut
  const nom = `piece-${piece.id}`
  return (
    <li className="min-w-0 bg-surface border border-border rounded-xl p-4 flex flex-col gap-3">
      <div className="min-w-0">
        <p id={`${nom}-titre`} className="text-sm font-semibold text-text break-words">
          {piece.libelle}
          {piece.essentielle && (
            <span className="ml-2 align-middle text-[10px] font-semibold px-1.5 py-0.5 rounded bg-primary-light text-primary whitespace-nowrap">
              essentielle
            </span>
          )}
        </p>
        {piece.aide && <p className="text-xs text-muted mt-0.5 break-words">{piece.aide}</p>}
      </div>

      <div role="radiogroup" aria-labelledby={`${nom}-titre`} className="flex flex-wrap gap-2">
        {STATUTS_PIECE.map(o => (
          <ChoixStatut key={o.cle} nom={nom} option={o} courant={statut}
            desactive={o.cle === 'sans_objet' && piece.essentielle}
            onChange={cle => onChange({ statut: cle })} />
        ))}
      </div>

      {(statut === 'fourni' || statut === 'manquant') && (
        <div className="min-w-0">
          <label htmlFor={`${nom}-ou`} className="block text-xs font-semibold text-muted mb-1">
            Où se trouve la pièce ? <span className="font-normal">(facultatif)</span>
          </label>
          <input id={`${nom}-ou`} value={reponse?.ou ?? ''} maxLength={300}
            onChange={e => onChange({ ou: e.target.value })}
            placeholder="Ex. : dossier partagé, export de l’outil d’emailing, courriel du client…"
            className="w-full min-w-0 text-sm px-3 py-2 rounded-lg border border-border bg-surface text-text" />
        </div>
      )}

      <Fondement fondement={piece.fondement} />
    </li>
  )
}

function Resultat({ evaluation, enCalcul, erreur }) {
  if (!evaluation) return null
  const alertes = evaluation.alertes ?? []
  const avecAlertes = evaluation.statut === 'complet' && alertes.length > 0
  const style = avecAlertes ? STYLE_STATUT.a_completer : (STYLE_STATUT[evaluation.statut] ?? STYLE_STATUT.a_completer)
  const nbARenseigner = evaluation.non_renseignees?.length ?? 0

  return (
    <div className="flex flex-col gap-3" aria-live="polite">
      <div className={`border rounded-xl px-4 py-3 ${style}`}>
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <p className="text-sm font-bold break-words min-w-0">{evaluation.libelle_statut}</p>
          {enCalcul && <span className="text-[11px] opacity-70">Calcul en cours…</span>}
        </div>
        <p className="text-xs mt-1">
          {evaluation.nb_fournies} pièce{evaluation.nb_fournies > 1 ? 's' : ''} sur {evaluation.nb_pieces}
          {' '}fournie{evaluation.nb_fournies > 1 ? 's' : ''}
          {nbARenseigner > 0 && ` · ${nbARenseigner} à renseigner`}
        </p>
      </div>

      {erreur && <p role="alert" className="text-xs text-red-700">{erreur}</p>}

      {alertes.length > 0 && (
        <div>
          <p className="text-xs font-bold text-text mb-2">
            {alertes.length} {alertes.length > 1 ? 'signaux' : 'signal'} d’alerte
          </p>
          <ul className="flex flex-col gap-2">
            {alertes.map((a, i) => {
              const t = TYPE_ALERTE[a.type] ?? TYPE_ALERTE.formulaire
              return (
                <li key={`${a.type}-${a.piece ?? i}`} className={`min-w-0 border rounded-lg px-3 py-2 ${t.cls}`}>
                  <span className={`inline-block text-[10px] font-bold px-1.5 py-0.5 rounded ${t.badge}`}>{t.titre}</span>
                  <p className="text-xs text-text mt-1 break-words">{a.message}</p>
                  {a.fondement?.citation && (
                    <p className="text-[11px] text-muted mt-0.5 break-words">Fondement : {a.fondement.citation}</p>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}

function Carte({ titre, aide, children }) {
  return (
    <section className="bg-surface border border-border rounded-xl p-5 shadow-sm flex flex-col gap-3 min-w-0">
      <div>
        <h2 className="text-sm font-bold text-text">{titre}</h2>
        {aide && <p className="text-xs text-muted mt-1">{aide}</p>}
      </div>
      {children}
    </section>
  )
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function Diligence() {
  const { id } = useParams()

  // Chargement : grille, dossier existant et identité de l'agence. Aucun résultat
  // n'est gardé d'une visite à l'autre : un échec ne reste donc jamais en mémoire.
  const [etat, setEtat] = useState('chargement')  // 'chargement' | 'ok' | 'erreur'
  const [erreurChargement, setErreurChargement] = useState('')
  const [tentative, setTentative] = useState(0)
  const [grille, setGrille] = useState(null)
  const [agence, setAgence] = useState(null)
  const [serveur, setServeur] = useState(null)  // dernière réponse de l'API : analyse, diligence, evaluation, formulaire

  // Ce que l'utilisateur est en train de saisir.
  const [segmentCle, setSegmentCle] = useState(null)
  const [reponses, setReponses] = useState({})
  const [formulaireId, setFormulaireId] = useState('')
  const [modifie, setModifie] = useState(false)

  // Résultat affiché : celui du serveur, ou celui du dernier calcul à la volée.
  const [evaluation, setEvaluation] = useState(null)
  const [formulaire, setFormulaire] = useState(null)
  const [enCalcul, setEnCalcul] = useState(false)
  const [erreurCalcul, setErreurCalcul] = useState('')
  const sequenceCalcul = useRef(0)

  const [enregistrement, setEnregistrement] = useState(false)
  const [retourEnregistrement, setRetourEnregistrement] = useState(null)

  // Formulaires de collecte proposés au rattachement.
  const [formulaires, setFormulaires] = useState(null)
  const [formulairesEnErreur, setFormulairesEnErreur] = useState(false)
  const [tentativeFormulaires, setTentativeFormulaires] = useState(0)

  const [messageOuvert, setMessageOuvert] = useState(false)
  const [copie, setCopie] = useState(false)
  const [alerteEnCours, setAlerteEnCours] = useState(false)
  const [retourAlerte, setRetourAlerte] = useState(null)

  const [decision, setDecision] = useState('')
  const [noteDecision, setNoteDecision] = useState('')
  const [decisionEnCours, setDecisionEnCours] = useState(false)
  const [retourDecision, setRetourDecision] = useState(null)

  const [pdfEnCours, setPdfEnCours] = useState(false)

  const demo = Boolean(agence?.demo)
  const segment = grille && segmentCle ? grille.segments[segmentCle] ?? null : null
  const dossierEnregistre = Boolean(serveur?.diligence)

  useEffect(() => {
    let annule = false
    Promise.all([
      api.getGrilleDiligence(),
      api.getDiligence(id),
      api.getAgence().catch(() => null),
    ]).then(async ([rg, rd, ra]) => {
      if (annule) return
      const echec = !rg.ok ? rg : !rd.ok ? rd : null
      if (echec) {
        const d = await lireJson(echec)
        if (annule) return
        setErreurChargement(
          echec === rd && rd.status === 404
            ? 'Cette analyse est introuvable dans votre compte.'
            : d.error || 'Le service n’a pas pu charger ce dossier.'
        )
        setEtat('erreur')
        return
      }
      const [g, d, a] = await Promise.all([rg.json(), rd.json(), ra?.ok ? ra.json().catch(() => null) : null])
      if (annule) return
      if (!ra?.ok) toast.error('Identité de l’agence indisponible : le rapport n’en portera pas le nom')
      setGrille(g)
      setAgence(a)
      setServeur(d)
      setEvaluation(d.evaluation)
      setFormulaire(d.formulaire)
      if (d.diligence && g.segments[d.diligence.segment]) {
        setSegmentCle(d.diligence.segment)
        setReponses(reponsesDepuisServeur(d.diligence.reponses))
        setFormulaireId(d.diligence.formulaire_analyse_id ?? '')
        setDecision(d.diligence.decision ?? '')
        setNoteDecision(d.diligence.decision_note ?? '')
      }
      setEtat('ok')
    }).catch(() => {
      if (annule) return
      setErreurChargement('La connexion au service a échoué.')
      setEtat('erreur')
    })
    return () => { annule = true }
  }, [id, tentative])

  useEffect(() => {
    let annule = false
    api.getAnalyses()
      .then(r => (r.ok ? r.json() : Promise.reject(new Error('http'))))
      .then(l => { if (!annule) setFormulaires(Array.isArray(l) ? l : []) })
      .catch(() => { if (!annule) setFormulairesEnErreur(true) })
    return () => { annule = true }
  }, [tentativeFormulaires])

  // Calcul à la volée : le résultat suit la saisie, sans rien enregistrer.
  // C'est aussi le seul calcul du compte de démonstration.
  useEffect(() => {
    sequenceCalcul.current += 1
    if (!modifie || !segmentCle || !segment) return
    const numero = sequenceCalcul.current
    const corps = {
      segment: segmentCle,
      reponses: reponsesPourEnvoi(segment, reponses),
      formulaire_analyse_id: formulaireId || null,
    }
    const minuteur = setTimeout(async () => {
      try {
        const r = await api.evaluerDiligence(corps)
        const d = await lireJson(r)
        if (numero !== sequenceCalcul.current) return
        if (!r.ok) {
          setErreurCalcul(d.error || 'Le résultat n’a pas pu être calculé.')
        } else {
          setErreurCalcul('')
          setEvaluation(d.evaluation)
          setFormulaire(d.formulaire)
        }
      } catch {
        if (numero !== sequenceCalcul.current) return
        setErreurCalcul('Connexion au service impossible : le résultat affiché n’est pas à jour.')
      }
      setEnCalcul(false)
    }, DELAI_EVALUATION_MS)
    return () => clearTimeout(minuteur)
  }, [modifie, segmentCle, segment, reponses, formulaireId])

  function marquerModifie() {
    setModifie(true)
    setEnCalcul(true)
    setRetourEnregistrement(null)
    setRetourAlerte(null)
  }

  function choisirSegment(cle) {
    if (cle === segmentCle) return
    if (Object.keys(reponses).length > 0 &&
        !window.confirm('Changer de segment efface les pièces déjà déclarées, car la liste des pièces n’est pas la même. Continuer ?')) return
    setSegmentCle(cle)
    setReponses({})
    marquerModifie()
  }

  function majPiece(pieceId, champs) {
    setReponses(r => ({ ...r, [pieceId]: { ou: '', ...r[pieceId], ...champs } }))
    marquerModifie()
  }

  async function enregistrer() {
    setEnregistrement(true)
    setRetourEnregistrement(null)
    try {
      const r = await api.saveDiligence(id, {
        segment: segmentCle,
        reponses: reponsesPourEnvoi(segment, reponses),
        formulaire_analyse_id: formulaireId || null,
      })
      const d = await lireJson(r)
      if (!r.ok) {
        setRetourEnregistrement({ type: 'erreur', texte: d.error || 'Impossible d’enregistrer le dossier.' })
        return
      }
      sequenceCalcul.current += 1  // un calcul à la volée encore en vol serait périmé
      setServeur(d)
      setEvaluation(d.evaluation)
      setFormulaire(d.formulaire)
      setErreurCalcul('')
      setEnCalcul(false)
      setModifie(false)
      setRetourEnregistrement({ type: 'ok', texte: 'Dossier enregistré.' })
      toast.success('Dossier enregistré')
    } catch {
      setRetourEnregistrement({ type: 'erreur', texte: 'Connexion au service impossible : le dossier n’a pas été enregistré.' })
    } finally {
      setEnregistrement(false)
    }
  }

  const brouillon = useMemo(
    () => (serveur && evaluation ? construireMessage({ analyse: serveur.analyse, segment, evaluation, agence }) : null),
    [serveur, segment, evaluation, agence]
  )
  const aDesPointsAlerter = Boolean(evaluation) &&
    ((evaluation.manquantes?.length ?? 0) > 0 || evaluation.alertes?.some(a => a.type === 'formulaire'))

  function copierMessage() {
    if (!brouillon) return
    navigator.clipboard.writeText(`Objet : ${brouillon.objet}\n\n${brouillon.corps}`)
      .then(() => {
        setCopie(true)
        toast.success('Message copié : collez-le dans votre messagerie')
        setTimeout(() => setCopie(false), 2500)
      })
      .catch(() => toast.error('Copie impossible : sélectionnez le texte et copiez-le manuellement'))
  }

  async function marquerAlerte() {
    setAlerteEnCours(true)
    setRetourAlerte(null)
    try {
      const r = await api.marquerAlerteEnvoyee(id)
      const d = await lireJson(r)
      if (!r.ok) { setRetourAlerte({ type: 'erreur', texte: d.error || 'Impossible d’enregistrer l’envoi.' }); return }
      setServeur(d)
      toast.success('Envoi de l’alerte enregistré')
    } catch {
      setRetourAlerte({ type: 'erreur', texte: 'Connexion au service impossible : l’envoi n’a pas été enregistré.' })
    } finally {
      setAlerteEnCours(false)
    }
  }

  async function enregistrerDecision() {
    setDecisionEnCours(true)
    setRetourDecision(null)
    try {
      const r = await api.enregistrerDecision(id, decision, noteDecision.trim())
      const d = await lireJson(r)
      if (!r.ok) { setRetourDecision({ type: 'erreur', texte: d.error || 'Impossible d’enregistrer la décision.' }); return }
      setServeur(d)
      toast.success('Décision enregistrée')
    } catch {
      setRetourDecision({ type: 'erreur', texte: 'Connexion au service impossible : la décision n’a pas été enregistrée.' })
    } finally {
      setDecisionEnCours(false)
    }
  }

  // Le dossier transmis au rapport : celui du serveur, ou son équivalent local
  // pour la démonstration, où rien n'est enregistré.
  function dossierPourRapport() {
    if (!demo) return serveur
    return {
      analyse: serveur.analyse,
      diligence: {
        segment: segmentCle,
        reponses: reponsesPourEnvoi(segment, reponses),
        formulaire_analyse_id: formulaireId || null,
        alerte_envoyee_le: null,
        decision: null,
        decision_le: null,
        decision_note: null,
        grille_version: grille.version,
        statut: evaluation.statut,
        updated_at: null,
      },
      evaluation,
      formulaire,
    }
  }

  async function rapportPdf() {
    setPdfEnCours(true)
    try {
      const r = await api.getAnalysis(id)
      if (!r.ok) { toast.error('Analyse introuvable'); return }
      const ligne = await r.json()
      generateReportPDF(resultatDepuisLigne(ligne), ligne.input_text ?? '', {
        agence, client: ligne.client_nom, reference: ligne.id, date: ligne.created_at,
        diligence: { dossier: dossierPourRapport(), grille },
      })
    } catch {
      toast.error('Impossible de générer le rapport')
    } finally {
      setPdfEnCours(false)
    }
  }

  // ── Rendu ───────────────────────────────────────────────────────────────────
  const analyse = serveur?.analyse
  const estFormulaire = analyse?.channel === 'formulaire'
  const lienRetour = analyse?.client_id ? `/dossiers?dossier=${analyse.client_id}` : '/dossiers'
  const lienFormulaire = analyse?.client_id ? `/app?dossier=${analyse.client_id}` : '/app'

  const optionsFormulaires = (formulaires ?? []).filter(a => a.channel === 'formulaire')
  if (formulaire && !optionsFormulaires.some(f => f.id === formulaire.id)) optionsFormulaires.unshift(formulaire)
  const libelleFormulaire = f => `${f.headline || 'Formulaire'} · ${dateCourte(f.created_at)}${f.client_nom ? ` · ${f.client_nom}` : ''}`

  const rapportPossible = demo ? Boolean(evaluation && segment) && !enCalcul : dossierEnregistre && !modifie

  return (
    <div className="min-h-screen bg-page-bg">
      <Header />
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8 flex flex-col gap-6 min-w-0">
        <Link to={lienRetour} className="text-xs font-semibold text-primary self-start">
          ← {analyse?.client_nom ? `Retour au dossier « ${analyse.client_nom} »` : 'Retour aux dossiers'}
        </Link>

        {/* Toujours visible, quel que soit l'état de la page */}
        <aside aria-label="Portée de la vérification"
          className="bg-info-bg border border-info-border rounded-xl px-4 py-3">
          <p className="text-xs text-text leading-relaxed">{AVERTISSEMENT}</p>
          {grille && <p className="text-[11px] text-muted mt-2">Grille de diligence, version {grille.version}</p>}
        </aside>

        {etat === 'chargement' && <p className="text-sm text-muted">Chargement du dossier…</p>}

        {etat === 'erreur' && (
          <div role="alert" className="bg-surface border border-red-200 rounded-xl px-5 py-4">
            <p className="text-sm font-bold text-text">Le dossier n’a pas pu être chargé</p>
            <p className="text-xs text-muted mt-1">{erreurChargement}</p>
            <button onClick={() => { setEtat('chargement'); setTentative(n => n + 1) }}
              className="mt-3 text-xs font-semibold px-3 py-1.5 rounded-lg text-white bg-primary">
              Réessayer
            </button>
          </div>
        )}

        {etat === 'ok' && analyse && (
          <>
            {/* En-tête de la campagne */}
            <div className="min-w-0">
              <h1 className="text-xl font-bold text-text break-words">Dossier de preuve de la campagne</h1>
              <p className="text-sm text-text font-semibold mt-1 break-words">{analyse.headline || 'Analyse sans titre'}</p>
              <p className="text-xs text-muted mt-1 break-words">
                {CANAUX[analyse.channel] ?? analyse.channel}
                {' · '}{analyse.client_nom ? `Dossier client « ${analyse.client_nom} »` : 'Sans dossier client'}
                {' · '}analysée le {dateCourte(analyse.created_at)}
              </p>
            </div>

            {demo && (
              <p role="status" className="text-xs rounded-lg px-3 py-2 bg-amber-50 text-amber-800 border border-amber-200">
                {MESSAGE_DEMO}. Vous pouvez tout remplir et voir le résultat, mais rien n’est conservé.
              </p>
            )}

            {estFormulaire ? (
              <Carte titre="Un formulaire est une pièce, pas une campagne">
                <p className="text-sm text-muted">
                  Le dossier de preuve se constitue sur la campagne de prospection. Ouvrez la campagne concernée,
                  puis rattachez-y ce formulaire de collecte depuis son dossier.
                </p>
              </Carte>
            ) : (
              <>
                {/* Segment */}
                <Carte titre="Qui sont les destinataires ?"
                  aide="Le choix détermine la liste des pièces à réunir.">
                  <div role="radiogroup" aria-label="Segment des destinataires" className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {Object.entries(grille.segments).map(([cle, s]) => (
                      <label key={cle} className="min-w-0 cursor-pointer">
                        <input type="radio" name="segment" value={cle} checked={segmentCle === cle}
                          onChange={() => choisirSegment(cle)} className="peer sr-only" />
                        <span className={`block h-full rounded-xl border p-3 peer-focus-visible:ring-2 peer-focus-visible:ring-primary ${
                          segmentCle === cle ? 'border-primary bg-primary-light' : 'border-border bg-surface'
                        }`}>
                          <span className="block text-sm font-semibold text-text break-words">{s.libelle}</span>
                          <span className="block text-xs text-muted mt-1 break-words">{s.aide}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                </Carte>

                {segment && (
                  <>
                    {/* Pièces */}
                    <section className="flex flex-col gap-3 min-w-0">
                      <div>
                        <h2 className="text-sm font-bold text-text">Pièces à réunir</h2>
                        <p className="text-xs text-muted mt-1">
                          Indiquez pour chaque pièce si elle est disponible, chez vous, votre client ou votre fournisseur de leads. RegulAI ne reçoit aucun document :
                          vous déclarez simplement ce que vous détenez.
                        </p>
                      </div>
                      <ul className="flex flex-col gap-3">
                        {segment.pieces.map(p => (
                          <PieceLigne key={p.id} piece={p} reponse={reponses[p.id]}
                            onChange={champs => majPiece(p.id, champs)} />
                        ))}
                      </ul>
                    </section>

                    {/* Formulaire rattaché */}
                    <Carte titre="Formulaire de collecte rattaché"
                      aide="Facultatif. Si vous avez analysé le formulaire par lequel les contacts ont été recueillis, rattachez-le : ses signaux d’alerte s’ajoutent au dossier.">
                      <label htmlFor="formulaire-rattache" className="sr-only">Formulaire de collecte rattaché</label>
                      <select id="formulaire-rattache" value={formulaireId}
                        onChange={e => { setFormulaireId(e.target.value); marquerModifie() }}
                        disabled={formulaires === null && !formulairesEnErreur}
                        className="w-full min-w-0 text-sm px-3 py-2 rounded-lg border border-border bg-surface text-text">
                        <option value="">Aucun formulaire rattaché</option>
                        {optionsFormulaires.map(f => <option key={f.id} value={f.id}>{libelleFormulaire(f)}</option>)}
                      </select>
                      {formulaires === null && !formulairesEnErreur && (
                        <p className="text-xs text-muted">Chargement de vos formulaires…</p>
                      )}
                      {formulairesEnErreur && (
                        <p role="alert" className="text-xs text-red-700">
                          Vos formulaires n’ont pas pu être chargés.{' '}
                          <button onClick={() => { setFormulairesEnErreur(false); setTentativeFormulaires(n => n + 1) }}
                            className="font-semibold underline">Réessayer</button>
                        </p>
                      )}
                      {formulaires && optionsFormulaires.length === 0 && (
                        <p className="text-xs text-muted">Vous n’avez encore analysé aucun formulaire de collecte.</p>
                      )}
                      {formulaires && formulaires.length >= LIMITE_ANALYSES && (
                        <p className="text-xs text-muted">
                          Seules vos {LIMITE_ANALYSES} analyses les plus récentes sont proposées.
                        </p>
                      )}
                      <Link to={lienFormulaire} className="text-xs font-semibold text-primary self-start">
                        Analyser un formulaire
                      </Link>
                    </Carte>

                    {/* Résultat et enregistrement */}
                    <Carte titre="Où en est le dossier ?">
                      <Resultat evaluation={evaluation} enCalcul={enCalcul} erreur={erreurCalcul} />
                      {!evaluation && (
                        <p className="text-xs text-muted">Renseignez les pièces ci-dessus : le résultat s’affichera ici.</p>
                      )}
                      {demo ? (
                        <p className="text-xs text-amber-800">{MESSAGE_DEMO}.</p>
                      ) : (
                        <div className="flex items-center gap-3 flex-wrap">
                          <button onClick={enregistrer} disabled={enregistrement || (dossierEnregistre && !modifie)}
                            className="text-sm font-semibold px-4 py-2 rounded-lg text-white bg-primary disabled:opacity-40">
                            {enregistrement ? 'Enregistrement…' : 'Enregistrer le dossier'}
                          </button>
                          {modifie && !enregistrement && <span className="text-xs text-muted">Modifications non enregistrées</span>}
                          <Retour retour={retourEnregistrement} />
                        </div>
                      )}
                    </Carte>

                    {/* Alerte au client */}
                    <Carte titre="Alerter votre client"
                      aide="Si des pièces manquent, prévenez votre client par écrit. Le message ci-dessous est un brouillon à relire : RegulAI ne l’envoie pas.">
                      {!aDesPointsAlerter ? (
                        <p className="text-xs text-muted">
                          {evaluation
                            ? 'Aucune pièce manquante ni signal du formulaire : il n’y a pas de message d’alerte à préparer.'
                            : 'Renseignez les pièces pour savoir si un message d’alerte est nécessaire.'}
                        </p>
                      ) : (
                        <>
                          <button onClick={() => setMessageOuvert(o => !o)} aria-expanded={messageOuvert}
                            className="self-start text-sm font-semibold px-4 py-2 rounded-lg border border-border text-primary bg-surface">
                            {messageOuvert ? 'Masquer le message d’alerte' : 'Préparer le message d’alerte au client'}
                          </button>
                          {messageOuvert && brouillon && (
                            <div className="flex flex-col gap-3 min-w-0">
                              <div className="bg-page-bg border border-border rounded-lg p-3 min-w-0">
                                <p className="text-xs text-muted">Objet</p>
                                <p className="text-sm font-semibold text-text break-words">{brouillon.objet}</p>
                                <p className="text-xs text-muted mt-3">Message</p>
                                <pre className="text-sm text-text whitespace-pre-wrap break-words font-sans leading-relaxed m-0">{brouillon.corps}</pre>
                              </div>
                              <div className="flex gap-2 flex-wrap">
                                <button onClick={copierMessage}
                                  className="text-sm font-semibold px-4 py-2 rounded-lg text-white bg-primary">
                                  {copie ? 'Copié' : 'Copier le message'}
                                </button>
                              </div>
                            </div>
                          )}
                        </>
                      )}

                      {serveur.diligence?.alerte_envoyee_le && (
                        <p className="text-xs font-semibold text-emerald-700">
                          Alerte envoyée le {dateLongue(serveur.diligence.alerte_envoyee_le)}
                        </p>
                      )}

                      {demo ? (
                        <p className="text-xs text-amber-800">{MESSAGE_DEMO} : l’envoi de l’alerte ne peut pas être consigné.</p>
                      ) : (
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center gap-3 flex-wrap">
                            <button onClick={marquerAlerte} disabled={alerteEnCours || !dossierEnregistre || modifie}
                              className="text-sm font-semibold px-4 py-2 rounded-lg border border-border text-text bg-surface disabled:opacity-40">
                              {alerteEnCours ? 'Enregistrement…' : 'J’ai envoyé l’alerte'}
                            </button>
                            <Retour retour={retourAlerte} />
                          </div>
                          {(!dossierEnregistre || modifie) && (
                            <p className="text-[11px] text-muted">Enregistrez d’abord le dossier pour consigner l’envoi.</p>
                          )}
                        </div>
                      )}
                    </Carte>

                    {/* Décision du client */}
                    <Carte titre="Décision du client"
                      aide="Notez ce que votre client a décidé après votre alerte.">
                      {serveur.diligence?.decision && (
                        <div className="bg-page-bg border border-border rounded-lg px-3 py-2 min-w-0">
                          <p className="text-xs font-semibold text-text break-words">
                            {grille.decisions[serveur.diligence.decision] ?? serveur.diligence.decision}
                          </p>
                          <p className="text-[11px] text-muted">Enregistrée le {dateLongue(serveur.diligence.decision_le)}</p>
                          {serveur.diligence.decision_note && (
                            <p className="text-xs text-text mt-1 whitespace-pre-wrap break-words">{serveur.diligence.decision_note}</p>
                          )}
                        </div>
                      )}
                      {demo ? (
                        <p className="text-xs text-amber-800">{MESSAGE_DEMO} : la décision du client ne peut pas être consignée.</p>
                      ) : (
                        <div className="flex flex-col gap-2 min-w-0">
                          <label htmlFor="decision" className="sr-only">Décision du client</label>
                          <select id="decision" value={decision} onChange={e => setDecision(e.target.value)}
                            disabled={!dossierEnregistre}
                            className="w-full min-w-0 text-sm px-3 py-2 rounded-lg border border-border bg-surface text-text disabled:opacity-60">
                            <option value="">Choisir une décision…</option>
                            {Object.entries(grille.decisions).map(([cle, libelle]) => <option key={cle} value={cle}>{libelle}</option>)}
                          </select>
                          <label htmlFor="note-decision" className="sr-only">Note sur la décision</label>
                          <textarea id="note-decision" value={noteDecision} maxLength={500} rows={3}
                            disabled={!dossierEnregistre}
                            onChange={e => setNoteDecision(e.target.value)}
                            placeholder="Note (facultatif) : date de l’échange, personne qui a décidé…"
                            className="w-full min-w-0 text-sm px-3 py-2 rounded-lg border border-border bg-surface text-text disabled:opacity-60" />
                          <p className="text-[11px] text-muted text-right">{noteDecision.length} / 500</p>
                          <div className="flex items-center gap-3 flex-wrap">
                            <button onClick={enregistrerDecision} disabled={!decision || decisionEnCours || !dossierEnregistre}
                              className="text-sm font-semibold px-4 py-2 rounded-lg text-white bg-primary disabled:opacity-40">
                              {decisionEnCours ? 'Enregistrement…' : 'Enregistrer la décision'}
                            </button>
                            <Retour retour={retourDecision} />
                          </div>
                          {!dossierEnregistre && (
                            <p className="text-[11px] text-muted">Enregistrez d’abord le dossier pour consigner la décision.</p>
                          )}
                        </div>
                      )}
                    </Carte>

                    {/* Rapport */}
                    <Carte titre="Rapport"
                      aide="Le rapport PDF reprend l’analyse de la campagne et le dossier de diligence tel qu’il est affiché.">
                      <div className="flex items-center gap-3 flex-wrap">
                        <button onClick={rapportPdf} disabled={pdfEnCours || !rapportPossible}
                          className="text-sm font-semibold px-4 py-2 rounded-lg border border-border text-primary bg-surface disabled:opacity-40">
                          {pdfEnCours ? 'Génération…' : 'Rapport PDF'}
                        </button>
                        {!rapportPossible && (
                          <span className="text-[11px] text-muted">
                            {demo ? 'Le rapport sera disponible une fois le résultat calculé.' : 'Enregistrez le dossier pour générer le rapport.'}
                          </span>
                        )}
                      </div>
                    </Carte>
                  </>
                )}
              </>
            )}
          </>
        )}

      </main>
    </div>
  )
}
