import { useState, useEffect, useRef, useCallback } from 'react'
import { toast } from 'sonner'
import { Link, useSearchParams } from 'react-router-dom'
import * as pdfjsLib from 'pdfjs-dist'
// Servi avec le site : même version que la bibliothèque, sans dépendre d'un CDN.
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { api } from '../api'
import { saveDraft, loadDraft, clearDraft } from '../lib/draft'
import { generateReportPDF, resultatDepuisLigne } from '../lib/generatePDF'
import { EXEMPLES, exemplePour } from '../lib/exemples'
import { faitsAjoutes, messageFaitsAjoutes } from '../lib/faitsAjoutes'
import { domaineAide, COUVERTURE_EN_CLAIR, lienSourceSur, VERDICTS, verdictDe, sousTitreVerdict } from '../lib/glossaire'
import { separerObjet, segmentsParChangements, segmentsParDiff, compteurSms, libellesQuestions, messageQuestions, messageClientRevoir } from '../lib/resultat'
import Header from '../components/Header'
import Assistant from '../components/Assistant'
import VerdictBadge from '../components/VerdictBadge'

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl

const MAX_CHARS = 10000
const REG_TAGS = ['RGPD', 'CNIL', 'Code de la consommation', 'LCEN', 'ARPP']

// Le layout deux colonnes de l'éditeur ne tient pas sous ~860 px : la liste de
// canaux passe alors en bandeau horizontal au-dessus de l'éditeur.
function useEstMobile(largeurMax = 860) {
  const [estMobile, setEstMobile] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(`(max-width: ${largeurMax}px)`).matches
  )
  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${largeurMax}px)`)
    const maj = e => setEstMobile(e.matches)
    mq.addEventListener('change', maj)
    setEstMobile(mq.matches)
    return () => mq.removeEventListener('change', maj)
  }, [largeurMax])
  return estMobile
}

const CHANNEL_TYPES = [
  { id: 'email',       label: 'Email' },
  { id: 'sms',         label: 'SMS' },
  { id: 'landing',     label: 'Landing page' },
  { id: 'publicite',   label: 'Publicité' },
  { id: 'social',      label: 'Social' },
  { id: 'influenceur', label: 'Influenceur' },
  { id: 'formulaire',  label: 'Formulaire' },
  { id: 'script',      label: 'Script d’appel' },
  { id: 'autre',       label: 'Autre' },
]

function detectChannel(text) {
  if (!text.trim()) return null
  const t = text.toLowerCase()
  if (/\[[ xX]\]|☐|☑|☒/.test(text) || (t.includes('e-mail :') && t.includes('nom :'))) return 'formulaire'
  // Un script d'appel se reconnaît à ses formules d'ouverture et à la mention d'enregistrement.
  if (/je vous appelle|je me permets de vous (appeler|contacter par téléphone)|appel (est )?enregistré|conversation (est )?enregistrée|bloctel|bonjour,? (madame,? |monsieur,? )?je suis [^.\n]{2,60} de (la )?(société|entreprise|maison)/.test(t)) return 'script'
  if (text.length <= 160 && !text.includes('\n')) return 'sms'
  if (t.includes('objet :') || t.includes('objet:') || t.includes('désabonnement') || t.includes('désinscription') || t.includes('cordialement')) return 'email'
  if (text.length > 400 && (t.includes('téléchargez') || t.includes('inscrivez') || t.includes('essai gratuit') || t.includes('démo'))) return 'landing'
  if (t.includes('offre') || t.includes('% de réduction') || t.includes('gratuit') || t.includes('-')) return 'publicite'
  if ((t.match(/#\w/g) || []).length >= 2) return 'social'
  if (text.length < 300) return 'sms'
  return 'autre'
}

function getChannelLabel(id) {
  return CHANNEL_TYPES.find(c => c.id === id)?.label ?? 'Autre'
}

function sha256(text) {
  // Simple browser-compatible hash using SubtleCrypto
  return Array.from(text).reduce((acc, c) => {
    return ((acc << 5) - acc) + c.charCodeAt(0) | 0
  }, 0).toString(16).replace('-', 'f')
}

async function extractPdfText(file) {
  const arrayBuffer = await file.arrayBuffer()
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise
  let text = ''
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i)
    const content = await page.getTextContent()
    text += content.items.map(item => item.str).join(' ') + '\n'
  }
  return { texte: text.trim(), pages: pdf.numPages }
}

// ── Templates Modal ────────────────────────────────────────────────────────────
function TemplatesModal({ onClose, onSelect, onExemple }) {
  const [templates, setTemplates] = useState([])
  const [loading, setLoading] = useState(true)
  const [selectedIndustry, setSelectedIndustry] = useState('Tous')

  useEffect(() => {
    api.getTemplates()
      .then(r => r.json())
      .then(d => { setTemplates(Array.isArray(d) ? d : []); setLoading(false) })
      .catch(() => setLoading(false))
  }, [])

  const industries = ['Tous', ...new Set(templates.map(t => t.industry))]
  const filtered = selectedIndustry === 'Tous' ? templates : templates.filter(t => t.industry === selectedIndustry)

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-surface border border-border rounded-xl shadow-xl w-full max-w-2xl max-h-[80vh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <div>
            <h2 className="text-base font-bold text-text">Modèles par secteur</h2>
            <p className="text-xs text-muted mt-0.5">Chargez un texte type pour voir ce que donne l'analyse</p>
          </div>
          <button onClick={onClose} className="text-muted hover:text-text transition-colors">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12"/>
            </svg>
          </button>
        </div>

        <div className="p-4 border-b border-border flex gap-2 flex-wrap">
          {industries.map(ind => (
            <button key={ind} onClick={() => setSelectedIndustry(ind)}
              className={`px-3 py-1 rounded-lg text-xs font-medium border transition-colors ${
                selectedIndustry === ind
                  ? 'bg-primary text-white border-primary'
                  : 'border-border text-muted hover:text-text'
              }`}>
              {ind}
            </button>
          ))}
        </div>

        <div className="overflow-y-auto flex-1 p-4 space-y-3">
          {loading && <p className="text-sm text-muted text-center py-8">Chargement des modèles…</p>}

          {/* Si le service de modèles ne répond pas, on ne laisse pas une liste
              vide : les exemples intégrés à l'application prennent le relais. */}
          {!loading && filtered.length === 0 && (
            <div className="py-6 text-center">
              <p className="text-sm font-semibold text-text">Les modèles de secteur ne sont pas disponibles</p>
              <p className="text-xs text-muted mt-1 mb-4 max-w-xs mx-auto leading-relaxed">
                Vous pouvez tout de même démarrer avec l'un de nos exemples.
              </p>
              <div className="flex flex-wrap gap-2 justify-center">
                {Object.keys(EXEMPLES).map(id => (
                  <button key={id} onClick={() => { onExemple(id); onClose() }}
                    className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-border text-text hover:border-primary hover:text-primary transition-colors">
                    {getChannelLabel(id)}
                  </button>
                ))}
              </div>
            </div>
          )}

          {!loading && filtered.map(t => (
            <div key={t.id} className="border border-border rounded-xl p-4 hover:border-primary/40 transition-colors cursor-pointer group"
              onClick={() => { onSelect(t.template_text); onClose() }}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-sm font-semibold text-text group-hover:text-primary transition-colors">{t.name}</span>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${t.is_compliant ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
                      {t.is_compliant ? 'Sans manquement' : 'Avec manquements'}
                    </span>
                  </div>
                  {t.description && <p className="text-xs text-muted">{t.description}</p>}
                  <p className="text-xs text-slate-400 mt-2 line-clamp-2">{t.template_text}</p>
                </div>
                <span className="text-xs text-primary opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">Utiliser →</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

// ── Duplicate Modal ─────────────────────────────────────────────────────────────
function DuplicateModal({ duplicate, onClose, onAnalyseAnyway }) {
  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-surface border border-border rounded-xl shadow-xl w-full max-w-md p-6">
        <div className="flex items-start gap-3 mb-4">
          <div className="w-8 h-8 rounded-full bg-amber-100 flex items-center justify-center flex-shrink-0">
            <svg className="w-4 h-4 text-amber-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/>
            </svg>
          </div>
          <div>
            <h3 className="text-sm font-bold text-text">Analyse similaire détectée</h3>
            <p className="text-xs text-muted mt-1">
              Vous avez déjà analysé ce texte le{' '}
              {new Date(duplicate.created_at).toLocaleDateString('fr-FR')}.
            </p>
            <VerdictBadge analyse={duplicate} className="mt-2" />
          </div>
        </div>
        <div className="flex gap-2">
          <button onClick={onClose}
            className="flex-1 py-2 border border-border rounded-lg text-sm font-medium text-muted hover:text-text hover:bg-slate-50 transition-colors">
            Annuler
          </button>
          <button onClick={onAnalyseAnyway}
            className="flex-1 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:opacity-90 transition-opacity">
            Analyser quand même
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Channel icons ───────────────────────────────────────────────────────────────
const CHANNEL_ICONS = {
  email: <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"/></svg>,
  sms: <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"/></svg>,
  landing: <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9"/></svg>,
  publicite: <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z"/></svg>,
  social: <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M7 20l4-16m2 16l4-16M6 9h14M4 15h14"/></svg>,
  influenceur: <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z"/></svg>,
  formulaire: <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"/></svg>,
  script: <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z"/></svg>,
  autre: <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>,
}

const CHANNEL_COLORS = {
  email:      { bg: 'oklch(0.93 0.05 268)', icon: 'oklch(0.46 0.19 268)' },
  sms:        { bg: 'oklch(0.93 0.05 295)', icon: 'oklch(0.42 0.18 295)' },
  landing:    { bg: 'oklch(0.93 0.05 220)', icon: 'oklch(0.42 0.18 220)' },
  publicite:  { bg: 'oklch(0.93 0.07 62)',  icon: 'oklch(0.50 0.18 62)'  },
  social:     { bg: 'oklch(0.93 0.05 148)', icon: 'oklch(0.44 0.16 148)' },
  influenceur:{ bg: 'oklch(0.93 0.05 12)',  icon: 'oklch(0.48 0.18 12)'  },
  formulaire: { bg: 'oklch(0.93 0.05 185)', icon: 'oklch(0.45 0.12 185)' },
  script:     { bg: 'oklch(0.93 0.05 330)', icon: 'oklch(0.46 0.16 330)' },
  autre:      { bg: 'oklch(0.93 0.01 268)', icon: 'oklch(0.50 0.01 268)' },
}

// ── Bandeau d'erreur d'analyse ──────────────────────────────────────────────────
// Un toast disparaît au bout de quelques secondes : si l'analyse échoue, on
// laisse à l'écran ce qui s'est passé et comment repartir.
function ErreurAnalyse({ message, onReessayer, onFermer }) {
  return (
    <div className="mb-4 bg-surface border border-red-200 rounded-xl" style={{ padding: '14px 16px' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
        <div className="bg-red-100" style={{ width: 22, height: 22, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: 1 }}>
          <svg width="12" height="12" className="text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01M4.93 19h14.14c1.54 0 2.5-1.67 1.73-3L13.73 4c-.77-1.33-2.69-1.33-3.46 0L3.2 16c-.77 1.33.19 3 1.73 3z"/>
          </svg>
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p className="text-sm font-bold text-text" style={{ margin: 0 }}>L'analyse n'a pas abouti</p>
          <p className="text-xs text-muted" style={{ margin: '3px 0 0' }}>
            {message} Votre texte est conservé ci-dessous, rien n'est perdu.
          </p>
          <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
            <button onClick={onReessayer}
              className="bg-primary text-white"
              style={{ fontSize: 12, fontWeight: 700, padding: '7px 14px', border: 'none', borderRadius: 8, cursor: 'pointer', fontFamily: 'inherit' }}>
              Relancer l'analyse
            </button>
            <button onClick={onFermer}
              className="border border-border text-muted hover:text-text"
              style={{ fontSize: 12, fontWeight: 600, padding: '7px 14px', background: 'transparent', borderRadius: 8, cursor: 'pointer', fontFamily: 'inherit' }}>
              Modifier le texte
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Bouton de canal, en liste (desktop) ou en pastille (mobile) ─────────────────
function BoutonCanal({ canal, selectionne, autoDetecte, premier, variante, onClick }) {
  const clr = CHANNEL_COLORS[canal.id] || CHANNEL_COLORS.autre
  const pastille = variante === 'pastille'

  return (
    <button onClick={onClick}
      aria-pressed={selectionne}
      style={{
        display: 'flex', alignItems: 'center', gap: pastille ? 7 : 10,
        width: pastille ? 'auto' : '100%',
        flexShrink: pastille ? 0 : undefined,
        padding: pastille ? '7px 12px 7px 8px' : '9px 14px',
        border: pastille ? `1.5px solid ${selectionne ? 'var(--color-primary)' : 'var(--color-border)'}` : 'none',
        borderTop: pastille ? undefined : (premier ? 'none' : '1px solid var(--color-border)'),
        borderRadius: pastille ? 99 : 0,
        background: selectionne ? 'var(--color-primary-light)' : (pastille ? 'var(--color-surface)' : 'transparent'),
        cursor: 'pointer', transition: 'background 0.12s, border-color 0.12s',
        textAlign: 'left', fontFamily: 'inherit', position: 'relative',
      }}>
      {selectionne && !pastille && (
        <div style={{
          position: 'absolute', left: 0, top: 6, bottom: 6,
          width: 3, background: 'var(--color-primary)', borderRadius: '0 3px 3px 0',
        }} />
      )}
      <div style={{
        width: pastille ? 22 : 28, height: pastille ? 22 : 28, borderRadius: pastille ? 6 : 7, flexShrink: 0,
        background: selectionne ? 'var(--color-primary)' : clr.bg,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        transition: 'background 0.12s',
      }}>
        <span style={{ color: selectionne ? '#fff' : clr.icon, display: 'flex', transform: pastille ? 'scale(0.7)' : 'none' }}>
          {CHANNEL_ICONS[canal.id]}
        </span>
      </div>
      <span style={{ fontSize: 13, fontWeight: selectionne ? 700 : 500, color: selectionne ? 'var(--color-primary)' : 'var(--color-text)', flex: pastille ? undefined : 1, whiteSpace: 'nowrap' }}>
        {canal.label}
      </span>
      {canal.id === 'email' && !pastille && (autoDetecte || selectionne) && (
        <span style={{ background: 'oklch(0.52 0.15 148)', color: '#fff', fontSize: 9, fontWeight: 700, padding: '1px 6px', borderRadius: 99 }}>
          Auto
        </span>
      )}
    </button>
  )
}

// ── Input View (Layout B — two-column split) ────────────────────────────────────

// ── Sélecteur de dossier client ──────────────────────────────────────────────
// Ranger l'analyse dans le dossier d'un client : le rapport portera son nom.
// Facultatif : sans dossier, l'analyse fonctionne comme avant.
function SelecteurDossier({ dossiers, valeur, onChange, onCreer }) {
  const [creation, setCreation] = useState(false)
  const [nom, setNom] = useState('')
  const [enCours, setEnCours] = useState(false)

  async function valider() {
    const n = nom.trim()
    if (!n) return
    setEnCours(true)
    const ok = await onCreer(n)
    setEnCours(false)
    if (ok) { setCreation(false); setNom('') }
  }

  const champ = {
    fontSize: 13, padding: '6px 10px', borderRadius: 8, fontFamily: 'inherit',
    border: '1px solid var(--color-border)', background: 'var(--color-surface)', color: 'var(--color-text)',
  }

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 10, minWidth: 0 }}>
      <label htmlFor="dossier-client" style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted)' }}>
        Dossier client
      </label>
      {creation ? (
        <>
          <input autoFocus value={nom} maxLength={80} placeholder="Nom du client"
            onChange={e => setNom(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') valider(); if (e.key === 'Escape') setCreation(false) }}
            style={{ ...champ, minWidth: 0, flex: '1 1 160px' }} aria-label="Nom du nouveau dossier" />
          <button onClick={valider} disabled={!nom.trim() || enCours}
            style={{ ...champ, cursor: 'pointer', fontWeight: 600, color: 'var(--color-primary)' }}>
            {enCours ? 'Création…' : 'Créer'}
          </button>
          <button onClick={() => { setCreation(false); setNom('') }}
            style={{ ...champ, cursor: 'pointer', border: 'none', background: 'transparent', color: 'var(--color-muted)' }}>
            Annuler
          </button>
        </>
      ) : (
        <select id="dossier-client" value={valeur ?? ''} style={{ ...champ, minWidth: 0, maxWidth: '100%' }}
          onChange={e => {
            if (e.target.value === '__nouveau') { setCreation(true); return }
            onChange(e.target.value || null)
          }}>
          <option value="">Sans dossier</option>
          {dossiers.map(d => <option key={d.id} value={d.id}>{d.nom}</option>)}
          <option value="__nouveau">+ Nouveau dossier…</option>
        </select>
      )}
    </div>
  )
}

// ── Sélecteur de campagne ─────────────────────────────────────────────────────
// Une campagne réunit plusieurs messages d'un même client (email, SMS, bannière,
// landing, post) pour produire un seul rapport. Facultatif, comme le dossier.
function SelecteurCampagne({ campagnes, valeur, onChange, onCreer, creationPossible, afficherClient, creationInitiale }) {
  const [creation, setCreation] = useState(Boolean(creationInitiale))
  const [nom, setNom] = useState('')
  const [enCours, setEnCours] = useState(false)

  async function valider() {
    const n = nom.trim()
    if (!n) return
    setEnCours(true)
    const ok = await onCreer(n)
    setEnCours(false)
    if (ok) { setCreation(false); setNom('') }
  }

  const champ = {
    fontSize: 13, padding: '6px 10px', borderRadius: 8, fontFamily: 'inherit',
    border: '1px solid var(--color-border)', background: 'var(--color-surface)', color: 'var(--color-text)',
  }

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 10, minWidth: 0 }}>
      <label htmlFor="campagne" style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted)' }}>
        Campagne
      </label>
      {creation ? (
        <>
          <input autoFocus value={nom} maxLength={120} placeholder="Ex. Black Friday 2026"
            onChange={e => setNom(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') valider(); if (e.key === 'Escape') setCreation(false) }}
            style={{ ...champ, minWidth: 0, flex: '1 1 160px' }} aria-label="Nom de la nouvelle campagne" />
          <button onClick={valider} disabled={!nom.trim() || enCours}
            style={{ ...champ, cursor: 'pointer', fontWeight: 600, color: 'var(--color-primary)' }}>
            {enCours ? 'Création…' : 'Créer'}
          </button>
          <button onClick={() => { setCreation(false); setNom('') }}
            style={{ ...champ, cursor: 'pointer', border: 'none', background: 'transparent', color: 'var(--color-muted)' }}>
            Annuler
          </button>
        </>
      ) : (
        <select id="campagne" value={valeur ?? ''} style={{ ...champ, minWidth: 0, maxWidth: '100%' }}
          onChange={e => {
            if (e.target.value === '__nouvelle') { setCreation(true); return }
            onChange(e.target.value || null)
          }}>
          <option value="">Message seul (hors campagne)</option>
          {campagnes.map(c => (
            <option key={c.id} value={c.id}>{afficherClient && c.client_nom ? `${c.nom} — ${c.client_nom}` : c.nom}</option>
          ))}
          {/* Compte de démonstration : le serveur refuse la création (403). */}
          {creationPossible && <option value="__nouvelle">+ Nouvelle campagne…</option>}
        </select>
      )}
    </div>
  )
}

function InputView({ text, setText, channel, setChannel, onSubmit, loading, draftRestored, onDismissDraft, fileInputRef, onPdfImport, onShowTemplates, onExemple, erreur, onReessayer, onFermerErreur, dossiers, dossierId, setDossierId, onCreerDossier, campagnes, campagneId, setCampagneId, onCreerCampagne, creationCampagnePossible, creationCampagneDemandee, demo }) {
  const [editorFocused, setEditorFocused] = useState(false)
  const estMobile = useEstMobile()
  const detectedId = detectChannel(text)
  const effectiveChannel = channel ?? detectedId
  const selChannel = CHANNEL_TYPES.find(c => c.id === effectiveChannel)
  const vide = !text.trim()
  const canalExemple = EXEMPLES[effectiveChannel] ? effectiveChannel : 'email'
  const exemple = exemplePour(canalExemple)
  // Deux autres canaux proposés, pour montrer que l'outil couvre plusieurs cas.
  const autresExemples = Object.keys(EXEMPLES).filter(id => id !== canalExemple).slice(0, 3)

  return (
    <div style={{ maxWidth: 1100, margin: '0 auto', padding: estMobile ? '20px 16px 32px' : '32px 24px' }}>
      {erreur && (
        <ErreurAnalyse message={erreur} onReessayer={onReessayer} onFermer={onFermerErreur} />
      )}

      {draftRestored && (
        <div className="mb-4 flex items-center justify-between gap-3 px-4 py-3 bg-amber-50 border border-amber-200 rounded-xl text-sm">
          <div className="flex items-center gap-2">
            <svg className="w-4 h-4 text-amber-600 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/>
            </svg>
            <span className="text-amber-800 font-medium">Brouillon restauré</span>
          </div>
          <button onClick={onDismissDraft} className="text-amber-600 hover:text-amber-800 text-xs underline">
            Ignorer
          </button>
        </div>
      )}

      {/* Two-column layout — une seule colonne sous 860 px */}
      <div style={{ display: 'grid', gridTemplateColumns: estMobile ? '1fr' : '260px 1fr', gap: estMobile ? 14 : 24, alignItems: 'start' }}>

        {/* ── Sélection du canal : liste latérale sur desktop, pastilles sur mobile ── */}
        {estMobile ? (
          <div style={{ minWidth: 0 }}>
            <p style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted)', marginBottom: 7 }}>
              Quel type de communication analysez-vous ?
            </p>
            <div style={{ display: 'flex', gap: 7, overflowX: 'auto', paddingBottom: 4, WebkitOverflowScrolling: 'touch' }}>
              {CHANNEL_TYPES.map(c => (
                <BoutonCanal key={c.id} canal={c} variante="pastille"
                  selectionne={effectiveChannel === c.id}
                  onClick={() => setChannel(channel === c.id ? null : c.id)} />
              ))}
            </div>
          </div>
        ) : (
          <div style={{ position: 'sticky', top: 72, minWidth: 0 }}>
            <div className="bg-surface border border-border rounded-xl overflow-hidden">
              {/* Sidebar header */}
              <div style={{ padding: '16px 16px 12px', borderBottom: '1px solid var(--color-border)' }}>
                <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-text)', marginBottom: 2 }}>Nouvelle analyse</p>
                <p style={{ fontSize: 11, color: 'var(--color-muted)' }}>Choisissez le canal de communication</p>
              </div>

              {/* Channel list */}
              <div>
                {CHANNEL_TYPES.map((c, i) => (
                  <BoutonCanal key={c.id} canal={c} variante="liste" premier={i === 0}
                    selectionne={effectiveChannel === c.id}
                    autoDetecte={channel === null && detectedId === c.id}
                    onClick={() => setChannel(channel === c.id ? null : c.id)} />
                ))}
              </div>

              {/* Ce que l'on vérifie, en langage courant */}
              <div style={{ padding: '14px 16px', borderTop: '1px solid var(--color-border)', background: 'var(--color-page-bg)' }}>
                <p style={{ fontSize: 10, fontWeight: 600, color: 'var(--color-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6 }}>
                  Ce que nous vérifions
                </p>
                <p style={{ fontSize: 11, color: 'var(--color-text)', lineHeight: 1.55, marginBottom: 8 }}>
                  {COUVERTURE_EN_CLAIR}
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                  {REG_TAGS.map(tag => (
                    <span key={tag} title={domaineAide(tag)}
                      style={{ fontSize: 10, padding: '2px 7px', borderRadius: 5, border: '1px solid var(--color-border)', color: 'var(--color-muted)', background: 'var(--color-surface)', fontWeight: 500, cursor: 'help' }}>
                      {tag}
                    </span>
                  ))}
                </div>
                <p style={{ fontSize: 10, color: 'var(--color-muted)', marginTop: 10, lineHeight: 1.5 }}>
                  Les PDF sont lus dans votre navigateur. Seul le texte extrait est envoyé pour analyse.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* ── Right editor ── */}
        {/* minWidth: 0 — sans quoi le contenu le plus large (le texte collé, la
            barre d'actions) empêcherait la colonne de rétrécir sur mobile. */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 0, minWidth: 0 }}>
          {/* minWidth: 0 sur chaque sélecteur : un nom de client ou de campagne long ne doit pas élargir la page. */}
          <div style={{ display: 'flex', flexWrap: 'wrap', columnGap: 20, minWidth: 0 }}>
            <SelecteurDossier dossiers={dossiers} valeur={dossierId} onChange={setDossierId} onCreer={onCreerDossier} />
            <SelecteurCampagne campagnes={campagnes} valeur={campagneId} onChange={setCampagneId}
              onCreer={onCreerCampagne} creationPossible={creationCampagnePossible} afficherClient={!dossierId}
              creationInitiale={creationCampagneDemandee} />
          </div>

          {/* Editor card */}
          <div
            onFocusCapture={() => setEditorFocused(true)}
            onBlurCapture={() => setEditorFocused(false)}
            style={{
              background: 'var(--color-surface)',
              border: `1.5px solid ${editorFocused ? 'var(--color-primary)' : 'var(--color-border)'}`,
              borderRadius: 12,
              overflow: 'hidden',
              transition: 'border-color 0.15s',
              boxShadow: editorFocused ? '0 0 0 3px oklch(0.46 0.19 268 / 0.08)' : 'none',
            }}>

            {/* Editor header */}
            <div style={{
              display: 'flex', alignItems: estMobile ? 'stretch' : 'center',
              justifyContent: 'space-between', gap: 10,
              flexDirection: estMobile ? 'column' : 'row',
              padding: '12px 16px', borderBottom: '1px solid var(--color-border)',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                {selChannel && (
                  <>
                    <div style={{
                      width: 24, height: 24, borderRadius: 6, flexShrink: 0,
                      background: CHANNEL_COLORS[selChannel.id]?.bg || CHANNEL_COLORS.autre.bg,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}>
                      <span style={{ color: CHANNEL_COLORS[selChannel.id]?.icon || CHANNEL_COLORS.autre.icon, display: 'flex', transform: 'scale(0.75)' }}>
                        {CHANNEL_ICONS[selChannel.id]}
                      </span>
                    </div>
                    <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text)' }}>{selChannel.label}</span>
                    {!estMobile && (
                      <span style={{ fontSize: 12, color: 'var(--color-muted)' }}>— communication commerciale</span>
                    )}
                  </>
                )}
                {!selChannel && (
                  <span style={{ fontSize: 13, color: 'var(--color-muted)' }}>Choisissez un canal, ou collez simplement votre texte</span>
                )}
              </div>
              <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                <button type="button" onClick={() => onExemple(canalExemple)}
                  style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '5px 10px', border: '1px solid var(--color-border)', borderRadius: 7, background: 'transparent', cursor: 'pointer', fontSize: 12, fontWeight: 500, color: 'var(--color-text)', fontFamily: 'inherit', transition: 'background 0.1s' }}
                  onMouseEnter={e => e.currentTarget.style.background = 'var(--color-page-bg)'}
                  onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                  <svg width="13" height="13" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z"/>
                  </svg>
                  Exemple
                </button>
                <button type="button" onClick={() => fileInputRef.current?.click()}
                  style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '5px 10px', border: '1px solid var(--color-border)', borderRadius: 7, background: 'transparent', cursor: 'pointer', fontSize: 12, fontWeight: 500, color: 'var(--color-text)', fontFamily: 'inherit', transition: 'background 0.1s' }}
                  onMouseEnter={e => e.currentTarget.style.background = 'var(--color-page-bg)'}
                  onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                  <svg width="13" height="13" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"/>
                  </svg>
                  PDF
                </button>
                {!estMobile && (
                  <button type="button" onClick={onShowTemplates}
                    style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '5px 10px', border: '1px solid var(--color-border)', borderRadius: 7, background: 'transparent', cursor: 'pointer', fontSize: 12, fontWeight: 500, color: 'var(--color-text)', fontFamily: 'inherit', transition: 'background 0.1s' }}
                    onMouseEnter={e => e.currentTarget.style.background = 'var(--color-page-bg)'}
                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                    <svg width="13" height="13" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"/>
                    </svg>
                    Modèles
                  </button>
                )}
                <input ref={fileInputRef} type="file" accept=".pdf" className="hidden" onChange={onPdfImport} />
              </div>
            </div>

            {/* Textarea — plus courte tant qu'elle est vide, pour laisser voir les exemples */}
            <textarea
              value={text}
              onChange={e => setText(e.target.value.slice(0, MAX_CHARS))}
              onKeyDown={e => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') onSubmit() }}
              placeholder={`Collez ici votre ${effectiveChannel ? getChannelLabel(effectiveChannel).toLowerCase() : 'texte commercial'}...`}
              style={{
                width: '100%', minHeight: vide ? (estMobile ? 150 : 200) : (estMobile ? 260 : 340),
                padding: '16px', border: 'none',
                outline: 'none', resize: 'vertical', fontSize: 14,
                color: 'var(--color-text)', background: 'transparent',
                lineHeight: 1.65, fontFamily: 'inherit', boxSizing: 'border-box',
                transition: 'min-height 0.2s',
              }}
            />

            {/* Page blanche : on propose un texte réaliste plutôt qu'un champ vide */}
            {vide && (
              <div style={{ padding: '14px 16px', borderTop: '1px solid var(--color-border)', background: 'var(--color-page-bg)' }}>
                <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-text)', margin: 0 }}>
                  Pas de texte sous la main ?
                </p>
                <p style={{ fontSize: 12, color: 'var(--color-muted)', margin: '3px 0 10px', lineHeight: 1.5 }}>
                  Chargez un exemple réaliste — vous verrez en une analyse ce que RegulAI repère et ce qu'il corrige.
                </p>

                <button type="button" onClick={() => onExemple(canalExemple)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 10, width: '100%', textAlign: 'left',
                    padding: '10px 12px', borderRadius: 10, cursor: 'pointer', fontFamily: 'inherit',
                    border: '1.5px solid var(--color-info-border)', background: 'var(--color-info-bg)',
                    transition: 'border-color 0.12s',
                  }}
                  onMouseEnter={e => e.currentTarget.style.borderColor = 'var(--color-primary)'}
                  onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--color-info-border)'}>
                  <div style={{
                    width: 28, height: 28, borderRadius: 7, flexShrink: 0,
                    background: 'var(--color-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}>
                    <span style={{ color: '#fff', display: 'flex', transform: 'scale(0.8)' }}>
                      {CHANNEL_ICONS[canalExemple]}
                    </span>
                  </div>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: 'block', fontSize: 13, fontWeight: 700, color: 'var(--color-primary)' }}>
                      Essayer avec un exemple : {exemple.titre}
                    </span>
                    <span style={{ display: 'block', fontSize: 11, color: 'var(--color-muted)', marginTop: 1 }}>
                      {exemple.resume}
                    </span>
                  </span>
                  <svg width="15" height="15" fill="none" viewBox="0 0 24 24" stroke="var(--color-primary)" strokeWidth={2.5} style={{ flexShrink: 0 }}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7"/>
                  </svg>
                </button>

                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
                  <span style={{ fontSize: 11, color: 'var(--color-muted)' }}>Autre canal :</span>
                  {autresExemples.map(id => (
                    <button key={id} type="button" onClick={() => onExemple(id)}
                      style={{
                        fontSize: 11, fontWeight: 600, padding: '3px 9px', borderRadius: 99,
                        border: '1px solid var(--color-border)', background: 'var(--color-surface)',
                        color: 'var(--color-muted)', cursor: 'pointer', fontFamily: 'inherit',
                      }}>
                      {getChannelLabel(id)}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Bottom bar — reactive bg when text entered */}
            <div style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10,
              padding: '10px 14px',
              background: text.length > 0 ? 'oklch(0.97 0.02 265)' : 'oklch(0.995 0.003 268)',
              borderTop: '1px solid var(--color-border)',
              transition: 'background 0.2s',
            }}>
              <div style={{ minWidth: 0 }}>
                <span style={{ fontSize: 11, color: 'var(--color-muted)' }}>
                  {text.length.toLocaleString('fr-FR')} / {MAX_CHARS.toLocaleString('fr-FR')} car.
                </span>
                {!estMobile && (
                  <span style={{ fontSize: 11, color: 'var(--color-faint)', marginLeft: 10 }}>⌘↵ pour analyser</span>
                )}
              </div>
              <AnalyseButton onClick={onSubmit} disabled={loading || !text.trim()} loading={loading} />
            </div>
          </div>

          <p style={{ fontSize: 11, color: 'var(--color-muted)', margin: '10px 2px 0', lineHeight: 1.5 }}>
            L'analyse prend environ 40 secondes. Vous obtenez un verdict, la version corrigée prête à envoyer et les questions à poser à votre client.
            {demo && ' Démonstration : vos textes ne sont visibles que par vous et sont effacés au bout de 7 jours environ.'}
          </p>
        </div>

      </div>
    </div>
  )
}

function AnalyseButton({ onClick, disabled, loading }) {
  const [hovered, setHovered] = useState(false)
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: 'flex', alignItems: 'center', gap: 7,
        padding: '8px 20px', borderRadius: 8, border: 'none',
        background: disabled ? 'oklch(0.75 0.05 268)' : 'var(--color-primary)',
        color: '#fff', fontSize: 13, fontWeight: 700, cursor: disabled ? 'not-allowed' : 'pointer',
        fontFamily: 'inherit', transition: 'transform 0.1s, box-shadow 0.1s',
        transform: hovered && !disabled ? 'translateY(-1px)' : 'translateY(0)',
        boxShadow: hovered && !disabled ? '0 4px 12px oklch(0.46 0.19 268 / 0.35)' : '0 1px 3px oklch(0.46 0.19 268 / 0.2)',
      }}>
      {loading ? (
        <><svg width="14" height="14" viewBox="0 0 24 24" fill="none" style={{ animation: 'spin 1s linear infinite' }}><circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" opacity="0.25"/><path fill="currentColor" opacity="0.75" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/></svg>Analyse...</>
      ) : (
        <><svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"/></svg>Analyser</>
      )}
    </button>
  )
}


// ── Passage modifié de la version corrigée ─────────────────────────────────────
// Surligné ; un clic (ou Entrée) montre ce qu'il remplace.
function Passage({ segment, montrerAvant }) {
  const [ouvert, setOuvert] = useState(false)
  const libelle = segment.avant ? `Avant : « ${segment.avant.trim()} »` : 'Ajouté'
  const basculer = () => setOuvert(o => !o)
  return (
    <>
      {montrerAvant && segment.avant && (
        <><span className="text-stop line-through">{segment.avant}</span>{' '}</>
      )}
      {segment.texte && (
        <span role="button" tabIndex={0} title={libelle} aria-label={`${segment.texte.trim()}. ${libelle}`} aria-expanded={ouvert}
          onClick={basculer}
          onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); basculer() } }}
          className="bg-mark text-mark-ink rounded cursor-pointer focus-visible:outline-2 focus-visible:outline-primary"
          style={{ padding: '0 2px', borderBottom: '1px dashed currentColor' }}>
          {ouvert ? (segment.avant ? `[avant : ${segment.avant.trim()}]` : '[ajouté]') : segment.texte}
        </span>
      )}
    </>
  )
}

function TexteSegments({ segments, texte, montrerAvant, objet }) {
  return (
    <div className={`bg-page-bg border border-border rounded-[10px] text-text ${objet ? 'font-bold' : ''}`}
      style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', padding: '12px 14px', fontSize: 14.5, lineHeight: 1.65 }}>
      {segments
        ? segments.map((s, i) => (s.change ? <Passage key={i} segment={s} montrerAvant={montrerAvant} /> : <span key={i}>{s.texte}</span>))
        : texte}
    </div>
  )
}

const STYLE_VERDICT = {
  corriger: { bandeau: 'bg-warn-soft border-warn/35', etiquette: 'text-warn' },
  rien:     { bandeau: 'bg-ok-soft border-ok/35',     etiquette: 'text-ok' },
  revoir:   { bandeau: 'bg-stop-soft border-stop/35', etiquette: 'text-stop' },
}

const BOUTON_PRINCIPAL = {
  corriger: 'Copier la version corrigée',
  rien: 'Copier le texte',
  revoir: 'Copier le message pour le client',
}

function Carte({ titre, idTitre, action, children }) {
  return (
    <section className="bg-surface border border-border rounded-[14px] min-w-0" aria-labelledby={idTitre}>
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border" style={{ padding: '14px 18px' }}>
        <h2 id={idTitre} className="text-[13px] font-bold uppercase tracking-[.06em] text-muted" style={{ margin: 0 }}>{titre}</h2>
        {action}
      </div>
      <div className="flex flex-col gap-3" style={{ padding: '16px 18px' }}>{children}</div>
    </section>
  )
}

const boutonPetit = 'text-[12.5px] font-semibold px-2.5 py-1 rounded-lg border border-border-strong bg-surface text-text hover:border-primary hover:text-primary'
const boutonNormal = 'inline-flex items-center gap-1.5 text-[13.5px] font-semibold px-3.5 py-2 rounded-[10px] border border-border-strong bg-surface text-text hover:border-primary hover:text-primary'

// ── Results View ───────────────────────────────────────────────────────────────
// Ordre des blocs repris de la maquette validée :
// verdict, version corrigée, ce qu'on a changé, questions au client, actions ;
// l'assistant à côté (au-dessus de 980 px) ou dessous. Le score n'est plus affiché :
// l'écran sert le marketeur, le PDF garde les références et le détail des risques.
function ResultsView({ result, originalText, analysisId, canal, onNewAnalysis, onAjouterMessage, campagne, agence }) {
  const [versionRetenue, setVersionRetenue] = useState(result.version_retenue ?? null)
  const [montrerOrigine, setMontrerOrigine] = useState(false)
  const [coches, setCoches] = useState({})
  // Le dossier de preuve ne concerne que la prospection directe.
  const peutConstituerDossier = Boolean(result.id) && ['email', 'sms', 'push', 'script'].includes(canal)
  const verdict = verdictDe(result)
  const style = STYLE_VERDICT[verdict]
  const questions = libellesQuestions(result.verifications_hors_texte)
  const changements = Array.isArray(result.changements) ? result.changements : []
  const modifications = Array.isArray(result.modifications) ? result.modifications : []
  const raisons = Array.isArray(result.unfixable_reasons) ? result.unfixable_reasons : []
  const nbModifications = changements.length || modifications.length
  const estSms = canal === 'sms'

  // Le texte livré : la version choisie dans l'assistant, sinon la version corrigée ;
  // quand il n'y a rien à corriger, le texte de l'utilisateur.
  const texteCorrige = result.corrected_text || (verdict === 'rien' ? originalText : '')
  const texteCourant = versionRetenue?.texte ?? texteCorrige
  const { objet, corps } = separerObjet(texteCourant)
  const origine = separerObjet(originalText)
  const surligner = verdict === 'corriger' && !versionRetenue && Boolean(result.corrected_text)
  let segObjet = null
  let segCorps = null
  if (surligner) {
    segObjet = objet != null ? segmentsParChangements(objet, changements) : null
    segCorps = segmentsParChangements(corps, changements)
    // Aucun passage retrouvé (ancienne analyse, ou « apres » non recopié mot pour mot) :
    // le diff mot à mot avec le texte d'origine prend le relais.
    if (!segObjet && !segCorps) {
      segObjet = objet != null ? segmentsParDiff(origine.objet ?? '', objet) : null
      segCorps = segmentsParDiff(origine.objet == null && objet != null ? originalText : origine.corps, corps)
    }
  }
  const alerteChiffres = texteCourant ? messageFaitsAjoutes(faitsAjoutes(originalText, texteCourant)) : null

  async function copier(texte, quoi) {
    try {
      await navigator.clipboard.writeText(texte)
      toast.success(`${quoi} copié${quoi === 'Les questions' ? 'es' : ''}`)
    } catch {
      toast.error('Copie refusée par le navigateur : sélectionnez le texte à la main')
    }
  }

  function copierPrincipal() {
    if (verdict === 'revoir') return copier(messageClientRevoir(raisons, questions), 'Message pour le client')
    return copier(texteCourant, verdict === 'rien' ? 'Texte' : 'Version corrigée')
  }

  async function utiliserVersion(echange) {
    try {
      const r = await api.choisirVersion(analysisId, echange.id)
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { toast.error(d.error || 'La version n’a pas pu être retenue'); return }
      setVersionRetenue(d.version_retenue)
      toast.success('Version remplacée : elle figurera dans le rapport')
    } catch {
      toast.error('Connexion au service impossible')
    }
  }

  async function revenirVersionCorrigee() {
    try {
      const r = await api.choisirVersion(analysisId, null)
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { toast.error(d.error || 'Impossible de revenir à la version corrigée'); return }
      setVersionRetenue(null)
      toast.success('Retour à la version corrigée')
    } catch {
      toast.error('Connexion au service impossible')
    }
  }

  function handleDownloadPDF() {
    generateReportPDF({ ...result, version_retenue: versionRetenue }, originalText, {
      agence,
      client: result.client_nom,
      reference: result.id,
      date: result.created_at,
    })
    toast.success('Rapport téléchargé')
  }

  const libelleCorps = estSms ? 'Texte du SMS' : objet != null ? 'Corps du message' : 'Texte'
  const sms = compteurSms(corps)

  return (
    <div className="mx-auto flex flex-col gap-4" style={{ maxWidth: 1180, padding: '20px 16px 60px' }}>

      {/* Page header */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h1 className="text-xl font-bold text-text" style={{ margin: 0 }}>Résultat de l'analyse</h1>
        <button onClick={onNewAnalysis}
          className="flex items-center gap-1.5 text-sm font-medium text-muted hover:text-text border border-border rounded-lg px-3 py-1.5 bg-surface hover:bg-slate-50 transition-colors">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4"/></svg>
          Nouvelle analyse
        </button>
      </div>

      {/* Texte tronqué : point de responsabilité, il doit être dit avant tout le reste */}
      {result.texte_tronque && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl" style={{ padding: '11px 14px' }}>
          <p className="text-xs text-amber-900 leading-relaxed" style={{ margin: 0 }}>
            <span className="font-bold">Texte analysé partiellement.</span> Votre texte dépasse 4 000 caractères :
            seul le début a été examiné. Découpez-le en plusieurs analyses pour couvrir l'ensemble.
          </p>
        </div>
      )}

      <div className="grid gap-4 items-start grid-cols-1 min-[980px]:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex flex-col gap-3.5 min-w-0">

          {/* ── 1. Verdict ── */}
          <section aria-live="polite" className={`flex flex-wrap items-center justify-between gap-3.5 border rounded-[14px] ${style.bandeau}`} style={{ padding: 18 }}>
            <div className="flex flex-col gap-0.5 min-w-0">
              <span className={`text-xs font-extrabold uppercase tracking-[.07em] ${style.etiquette}`}>{VERDICTS[verdict].label}</span>
              <p className="text-[21px] font-extrabold text-text leading-snug" style={{ margin: 0, textWrap: 'balance' }}>
                {sousTitreVerdict(verdict, nbModifications)}
              </p>
            </div>
            <button type="button" onClick={copierPrincipal} disabled={verdict !== 'revoir' && !texteCourant}
              className="bg-primary text-white font-semibold rounded-[10px] hover:brightness-110 disabled:opacity-50"
              style={{ padding: '11px 18px', fontSize: 14.5 }}>
              {BOUTON_PRINCIPAL[verdict]}
            </button>
          </section>

          {/* ── 2. Version corrigée ── */}
          {verdict !== 'revoir' && (
            <Carte titre={verdict === 'rien' ? 'Votre texte' : 'Version corrigée'} idTitre="t-version"
              action={surligner && (
                <label className="inline-flex items-center gap-2 text-[13px] text-muted">
                  <input type="checkbox" checked={montrerOrigine} onChange={e => setMontrerOrigine(e.target.checked)}
                    className="accent-primary" style={{ width: 16, height: 16 }} />
                  Montrer le texte d'origine
                </label>
              )}>
              {!texteCourant ? (
                <p className="text-sm text-muted" style={{ margin: 0 }}>Aucune version corrigée n'a été produite pour ce message.</p>
              ) : (
                <>
                  {objet != null && (
                    <div className="flex flex-col gap-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold uppercase tracking-[.05em] text-muted">
                        <span>Objet</span>
                        <span className="font-normal normal-case tracking-normal tabular-nums" style={{ fontFamily: 'ui-monospace, Menlo, monospace' }}>{objet.length} caractères</span>
                        <button type="button" className={boutonPetit} onClick={() => copier(objet, 'Objet')}>Copier l'objet</button>
                      </div>
                      <TexteSegments segments={segObjet} texte={objet} montrerAvant={montrerOrigine} objet />
                    </div>
                  )}
                  <div className="flex flex-col gap-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold uppercase tracking-[.05em] text-muted">
                      <span>{libelleCorps}</span>
                      {estSms && (
                        <span className="font-normal normal-case tracking-normal tabular-nums" style={{ fontFamily: 'ui-monospace, Menlo, monospace' }}>
                          {sms.caracteres} caractères · {sms.sms} SMS
                        </span>
                      )}
                      <button type="button" className={boutonPetit} onClick={() => copier(corps, objet != null ? 'Corps' : 'Texte')}>
                        {objet != null ? 'Copier le corps' : 'Copier le texte'}
                      </button>
                    </div>
                    <TexteSegments segments={segCorps} texte={corps} montrerAvant={montrerOrigine} />
                  </div>
                  {surligner && (segObjet || segCorps) && (
                    <p className="text-[13px] text-muted" style={{ margin: 0 }}>
                      Les passages surlignés ont été modifiés : cliquez dessus pour voir l'original.
                    </p>
                  )}
                  {alerteChiffres && (
                    <p role="note" className="text-[12.5px] leading-normal bg-warn-soft text-warn border border-warn/30 rounded-lg" style={{ margin: 0, padding: '8px 12px' }}>
                      {alerteChiffres}
                    </p>
                  )}
                  {versionRetenue && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <p className="text-[12.5px] font-semibold text-ok" style={{ margin: 0 }}>
                        Version choisie : {versionRetenue.demande ? `« ${versionRetenue.demande} »` : 'réécriture de l’assistant'}. Revérifiée, elle figurera dans le rapport.
                        {versionRetenue.nb_points > 0 && ` ${versionRetenue.nb_points} point${versionRetenue.nb_points > 1 ? 's' : ''} relevé${versionRetenue.nb_points > 1 ? 's' : ''} à la revérification.`}
                      </p>
                      <button type="button" onClick={revenirVersionCorrigee} className="text-[12.5px] font-semibold text-primary underline">
                        Revenir à la version corrigée
                      </button>
                    </div>
                  )}
                </>
              )}
            </Carte>
          )}

          {/* ── 3. Ce qu'on a changé, et pourquoi ── */}
          {verdict !== 'rien' && (verdict === 'revoir' ? raisons.length > 0 : nbModifications > 0) && (
            <Carte titre={verdict === 'revoir' ? 'Pourquoi une réécriture ne suffit pas' : 'Ce qu’on a changé, et pourquoi'} idTitre="t-chgs">
              <ol className="flex flex-col gap-2.5" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                {(verdict === 'revoir' ? raisons.map(r => ({ pourquoi: r })) : changements.length ? changements : modifications.map(m => ({ pourquoi: m })))
                  .map((c, i) => {
                    const url = lienSourceSur(c.source?.source_url)
                    const pourquoi = String(c.pourquoi ?? '')
                    return (
                      <li key={i} className="grid gap-2.5 items-start" style={{ gridTemplateColumns: 'auto minmax(0, 1fr)' }}>
                        <span aria-hidden="true" className="bg-primary-light text-primary text-xs font-extrabold rounded-full grid place-items-center" style={{ width: 22, height: 22 }}>{i + 1}</span>
                        <div className="min-w-0 text-sm text-text" style={{ overflowWrap: 'anywhere' }}>
                          {c.apres && (
                            <p className="font-semibold" style={{ margin: 0 }}>
                              {c.avant && <><del className="text-stop">{c.avant}</del> → </>}
                              <ins className="text-ok" style={{ textDecoration: 'none' }}>{c.apres}</ins>
                            </p>
                          )}
                          {pourquoi && <p style={{ margin: 0 }}>{pourquoi.charAt(0).toUpperCase() + pourquoi.slice(1)}</p>}
                          {c.source?.citation && (
                            <p className="text-xs text-muted" style={{ margin: 0 }}>
                              Source : {url ? <a href={url} target="_blank" rel="noopener noreferrer" className="underline">{c.source.citation}</a> : c.source.citation}
                              {c.source.certitude === 'a_verifier' && ' (référence à confirmer)'}
                            </p>
                          )}
                        </div>
                      </li>
                    )
                  })}
              </ol>
            </Carte>
          )}

          {/* ── 4. À faire confirmer par votre client ── */}
          {questions.length > 0 && (
            <Carte titre="À faire confirmer par votre client" idTitre="t-qs"
              action={<button type="button" className={boutonPetit} onClick={() => copier(messageQuestions(questions), 'Les questions')}>Copier les questions</button>}>
              <p className="text-[13px] text-muted" style={{ margin: 0 }}>Ces points ne se lisent pas dans le texte. Envoyez-les à votre client avant l'envoi.</p>
              <ul className="flex flex-col gap-2" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                {questions.map((q, i) => (
                  <li key={i}>
                    <label htmlFor={`q${i}`} className="grid gap-2.5 items-start text-sm text-text cursor-pointer" style={{ gridTemplateColumns: 'auto minmax(0, 1fr)' }}>
                      <input type="checkbox" id={`q${i}`} checked={Boolean(coches[i])} onChange={e => setCoches(c => ({ ...c, [i]: e.target.checked }))}
                        className="accent-primary" style={{ width: 16, height: 16, marginTop: 3 }} />
                      <span className="min-w-0" style={{ overflowWrap: 'anywhere' }}>{q}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </Carte>
          )}

          {/* ── Campagne : poursuivre avec un autre message, ou ouvrir le rapport ── */}
          {result.campagne_id && (
            <div className="bg-surface border border-border rounded-[14px] min-w-0" style={{ padding: '12px 18px', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <div style={{ flex: '1 1 220px', minWidth: 0 }}>
                <p className="text-sm font-bold text-text" style={{ margin: 0, overflowWrap: 'anywhere' }}>
                  Message ajouté à la campagne{campagne?.nom ? ` « ${campagne.nom} »` : ''}
                </p>
                <p className="text-xs text-muted" style={{ margin: '2px 0 0' }}>
                  Contrôlez les autres messages de la campagne pour obtenir un seul rapport, à remettre à votre client.
                </p>
              </div>
              <Link to={`/campagnes/${result.campagne_id}`} className={boutonNormal}>Voir la campagne</Link>
            </div>
          )}

          {/* ── Dossier de preuve (prospection) ── */}
          {peutConstituerDossier && (
            <div className="bg-surface border border-border rounded-[14px] min-w-0" style={{ padding: '12px 18px', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <div style={{ flex: '1 1 220px', minWidth: 0 }}>
                <p className="text-sm font-bold text-text" style={{ margin: 0 }}>Vous prospectez des contacts ?</p>
                <p className="text-xs text-muted" style={{ margin: '2px 0 0' }}>
                  Réunissez les pièces demandées à votre client, alertez-le de celles qui manquent et consignez sa décision.
                </p>
              </div>
              <Link to={`/diligence/${result.id}`} className={boutonNormal}>Constituer le dossier de preuve</Link>
            </div>
          )}

          {/* ── 6. Actions ── */}
          <div className="flex flex-wrap gap-2.5">
            {/* Compte de démonstration : sa campagne d'exemple est en lecture seule (403). */}
            {result.campagne_id && !agence?.demo && (
              <button type="button" className={boutonNormal} onClick={onAjouterMessage}>Ajouter à la campagne</button>
            )}
            <button type="button" className={boutonNormal} onClick={handleDownloadPDF}>Rapport PDF pour le client</button>
          </div>
        </div>

        {/* ── 5. Assistant ── */}
        <Assistant analyseId={analysisId} verdict={verdict} canal={canal}
          versionRetenueId={versionRetenue?.echange_id ?? null} onUtiliser={utiliserVersion} />
      </div>
    </div>
  )
}

// ── Analysis Progress ────────────────────────────────────────────────────────────
// L'analyse dure 30 à 40 secondes : c'est le moment où l'on perd les gens. On
// montre donc ce qui se passe, étape par étape, plutôt qu'un simple spinner.
// Les durées sont un rythme d'affichage, pas une mesure : la dernière étape
// reste active jusqu'au retour du serveur. On n'affiche volontairement aucun
// pourcentage de complétion, qui serait inventé.
const ANALYSIS_STEPS = [
  {
    label: 'Lecture du texte',
    detail: 'Identification du canal, des offres annoncées et des mentions déjà présentes.',
    duration: 4000,
  },
  {
    label: 'Vérification des données personnelles et de la prospection',
    detail: 'Consentement, désinscription, identification de l\'expéditeur (RGPD, CNIL).',
    duration: 12000,
  },
  {
    label: 'Contrôle des pratiques commerciales',
    detail: 'Prix de référence, promesses, urgence, allégations (Code de la consommation).',
    duration: 12000,
  },
  {
    label: 'Rédaction de la version corrigée',
    detail: 'Réécriture de votre texte avec les mentions manquantes.',
    duration: null,
  },
]

function AnalysisProgress() {
  const [step, setStep] = useState(0)
  const [secondes, setSecondes] = useState(0)

  useEffect(() => {
    let t
    function advance(i) {
      const s = ANALYSIS_STEPS[i]
      if (!s || s.duration === null) return
      t = setTimeout(() => {
        setStep(i + 1)
        advance(i + 1)
      }, s.duration)
    }
    advance(0)
    const chrono = setInterval(() => setSecondes(s => s + 1), 1000)
    return () => { clearTimeout(t); clearInterval(chrono) }
  }, [])

  const longue = secondes >= 50

  return (
    <div className="max-w-lg mx-auto px-4 py-12 sm:py-16 flex flex-col items-center gap-7">
      <div className="text-center">
        <div className="w-11 h-11 rounded-full border-4 border-primary/20 border-t-primary animate-spin mx-auto mb-4"/>
        <h2 className="text-lg font-bold text-text mb-1">Analyse en cours</h2>
        <p className="text-sm text-muted">
          Comptez environ 40 secondes. Vous pouvez laisser cet onglet ouvert.
        </p>
      </div>

      {/* Barre indéterminée : elle indique une activité, pas une progression chiffrée */}
      <div className="w-full">
        <div style={{ height: 4, borderRadius: 99, background: 'var(--color-border)', overflow: 'hidden' }}>
          <div style={{
            width: '30%', height: '100%', borderRadius: 99,
            background: 'var(--color-primary)',
            animation: 'barreIndeterminee 1.8s ease-in-out infinite',
          }} />
        </div>
        <div className="flex items-center justify-between mt-2">
          <span className="text-xs text-muted">{secondes} s écoulées</span>
          <span className="text-xs text-faint">Étapes indicatives</span>
        </div>
      </div>

      <div className="w-full space-y-2.5">
        {ANALYSIS_STEPS.map((s, i) => (
          <div key={i} className={`flex items-start gap-3 px-4 py-3 rounded-xl border transition-all duration-500 ${
            i < step
              ? 'bg-emerald-50 border-emerald-200'
              : i === step
              ? 'bg-primary-light border-primary/30 shadow-sm'
              : 'bg-surface border-border opacity-50'
          }`}>
            {i < step ? (
              <div className="w-5 h-5 rounded-full bg-emerald-500 flex items-center justify-center flex-shrink-0 mt-0.5">
                <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7"/>
                </svg>
              </div>
            ) : i === step ? (
              <div className="w-5 h-5 rounded-full border-2 border-primary flex items-center justify-center flex-shrink-0 mt-0.5">
                <div className="w-2 h-2 rounded-full bg-primary animate-pulse"/>
              </div>
            ) : (
              <div className="w-5 h-5 rounded-full border-2 border-border-strong flex-shrink-0 mt-0.5"/>
            )}
            <div className="min-w-0">
              <p className={`text-sm font-semibold leading-snug ${
                i < step ? 'text-emerald-700' : i === step ? 'text-primary' : 'text-muted'
              }`}>{s.label}</p>
              {i === step && (
                <p className="text-xs text-muted mt-0.5 leading-relaxed">{s.detail}</p>
              )}
            </div>
          </div>
        ))}
      </div>

      {longue && (
        <p className="text-xs text-muted text-center max-w-sm leading-relaxed">
          C'est plus long que d'habitude — les textes longs demandent davantage de vérifications.
          L'analyse est toujours en cours, ne fermez pas la page.
        </p>
      )}
    </div>
  )
}

// ── Main Page ───────────────────────────────────────────────────────────────────
export default function Analyse() {
  // Lazy initialisers — loadDraft() s'exécute une seule fois au montage,
  // sans passer par un useEffect qui déclencherait un second render.
  const [text, setText] = useState(() => loadDraft()?.text ?? '')
  const [channel, setChannel] = useState(() => loadDraft()?.channel ?? null)
  const [result, setResult] = useState(null)
  const [analysisId, setAnalysisId] = useState(null)
  const [canalAnalyse, setCanalAnalyse] = useState(null)
  const [loading, setLoading] = useState(false)
  const [draftRestored, setDraftRestored] = useState(() => !!loadDraft()?.text)
  const [showTemplates, setShowTemplates] = useState(false)
  const [duplicateData, setDuplicateData] = useState(null)
  const [pendingSubmit, setPendingSubmit] = useState(false)
  const [erreur, setErreur] = useState('')
  const [searchParams, setSearchParams] = useSearchParams()
  // Lien « Ouvrir le résultat » depuis l'historique : ?analyse=<id>
  const analyseOuverte = searchParams.get('analyse')
  const [ouverture, setOuverture] = useState(() => Boolean(analyseOuverte))
  const [dossiers, setDossiers] = useState([])
  // Lien « Nouvelle analyse pour ce dossier » depuis la page Dossiers : ?dossier=<id>
  const [dossierId, setDossierId] = useState(() => searchParams.get('dossier'))
  const [campagnes, setCampagnes] = useState([])
  // Lien « Ajouter un message » depuis la page d'une campagne : ?campagne=<id>
  const [campagneId, setCampagneId] = useState(() => searchParams.get('campagne'))
  const [agence, setAgence] = useState(null)
  const campagneIdInitial = useRef(searchParams.get('campagne')).current
  const fileInputRef = useRef(null)
  const draftTimerRef = useRef(null)

  // Auto-save draft with debounce
  const handleSetText = useCallback((val) => {
    setText(val)
    if (draftTimerRef.current) clearTimeout(draftTimerRef.current)
    draftTimerRef.current = setTimeout(() => saveDraft(val, channel), 1000)
  }, [channel])

  async function handlePdfImport(e) {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const { texte, pages } = await extractPdfText(file)
      handleSetText(texte.slice(0, MAX_CHARS))
      toast.success(`PDF importé — ${pages} page${pages > 1 ? 's' : ''} extraite${pages > 1 ? 's' : ''}`)
    } catch {
      toast.error('Impossible de lire ce PDF — copiez-collez le texte directement.')
    }
    e.target.value = ''
  }

  // Charge un exemple prêt à analyser : c'est la sortie de secours de la page
  // blanche. On aligne aussi le canal sur celui de l'exemple.
  function handleExemple(canal) {
    const exemple = exemplePour(canal)
    setChannel(EXEMPLES[canal] ? canal : 'email')
    handleSetText(exemple.texte)
    setDraftRestored(false)
    setErreur('')
    toast.success(`Exemple chargé : ${exemple.titre.toLowerCase()}`)
  }

  useEffect(() => {
    let annule = false
    api.getClients().then(r => (r.ok ? r.json() : []))
      .then(liste => {
        if (annule) return
        setDossiers(Array.isArray(liste) ? liste : [])
        // Un identifiant de dossier inconnu (supprimé, ou lien d'un autre compte)
        // est ignoré plutôt que d'échouer à l'envoi.
        setDossierId(id => (id && Array.isArray(liste) && liste.some(d => d.id === id) ? id : null))
      })
      .catch(() => {})
    api.getCampagnes().then(r => (r.ok ? r.json() : []))
      .then(liste => {
        if (annule) return
        const l = Array.isArray(liste) ? liste : []
        setCampagnes(l)
        // Comme pour le dossier : une campagne inconnue (supprimée, ou lien d'un autre
        // compte) est ignorée. Une campagne rattachée à un client sélectionne aussi son dossier.
        const retenue = l.find(c => c.id === campagneIdInitial)
        setCampagneId(id => (id && l.some(c => c.id === id) ? id : null))
        // La campagne demandée par le lien l'emporte : son dossier devient celui de l'analyse.
        if (retenue?.client_id) setDossierId(retenue.client_id)
      })
      .catch(() => {})
    api.getAgence().then(r => (r.ok ? r.json() : null))
      .then(a => { if (!annule) setAgence(a) })
      .catch(() => {})
    return () => { annule = true }
  }, [])

  // Réouverture d'une analyse enregistrée : même écran de résultat, avec son assistant
  // et sa version retenue. Aucun appel au modèle.
  useEffect(() => {
    if (!analyseOuverte) return
    let annule = false
    api.getAnalysis(analyseOuverte)
      .then(async r => {
        const d = await r.json().catch(() => ({}))
        if (annule) return
        if (!r.ok) { toast.error(d.error || 'Analyse introuvable'); return }
        setText(d.input_text ?? '')
        setResult(resultatDepuisLigne(d))
        setAnalysisId(d.id)
        setCanalAnalyse(d.channel)
      })
      .catch(() => { if (!annule) toast.error('Connexion au service impossible') })
      .finally(() => { if (!annule) setOuverture(false) })
    return () => { annule = true }
  }, [analyseOuverte])

  // Changer de client écarte la campagne d'un autre client : un message ne doit
  // pas finir dans le rapport d'un client qui n'est pas le sien.
  function changerDossier(id) {
    setDossierId(id)
    // La liste affichée ne montre que les campagnes du dossier choisi : une campagne
    // d'un autre dossier, ou sans dossier, ne doit pas rester sélectionnée en coulisse.
    setCampagneId(c => {
      const camp = campagnes.find(x => x.id === c)
      return camp && (id == null || camp.client_id === id) ? c : null
    })
  }

  function changerCampagne(id) {
    setCampagneId(id)
    const camp = campagnes.find(x => x.id === id)
    if (camp?.client_id) setDossierId(camp.client_id)
  }

  // Liste filtrée par le dossier sélectionné ; sans dossier, toutes les campagnes.
  const campagnesAffichees = dossierId ? campagnes.filter(c => c.client_id === dossierId) : campagnes

  async function creerCampagne(nom) {
    try {
      const r = await api.createCampagne(nom, dossierId)
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { toast.error(d.error || 'Impossible de créer la campagne'); return false }
      setCampagnes(liste => [d, ...liste])
      setCampagneId(d.id)
      toast.success(`Campagne « ${d.nom} » créée`)
      return true
    } catch {
      toast.error('Connexion au service impossible')
      return false
    }
  }

  async function creerDossier(nom) {
    try {
      const r = await api.createClient(nom)
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { toast.error(d.error || 'Impossible de créer le dossier'); return false }
      setDossiers(liste => [...liste, d].sort((a, b) => a.nom.localeCompare(b.nom, 'fr')))
      changerDossier(d.id)
      toast.success(`Dossier « ${d.nom} » créé`)
      return true
    } catch {
      toast.error('Connexion au service impossible')
      return false
    }
  }

  async function submitAnalysis() {
    setLoading(true)
    setErreur('')
    setPendingSubmit(false)
    setDuplicateData(null)
    const effectiveChannel = channel ?? detectChannel(text) ?? 'autre'
    try {
      const res = await api.analyse(text, effectiveChannel, dossierId, campagneId)
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        const message = data.error || "Le service n'a pas pu traiter ce texte."
        setErreur(message)
        toast.error(message)
        return
      }
      clearDraft()
      setResult(data)
      setAnalysisId(data.id ?? null)
      setCanalAnalyse(effectiveChannel)
    } catch {
      setErreur('La connexion au service a échoué.')
      toast.error('Connexion au service impossible')
    } finally {
      setLoading(false)
    }
  }

  async function handleSubmit() {
    if (!text.trim()) { toast.error('Collez un texte ou chargez un exemple avant de lancer l\'analyse.'); return }

    // Check for duplicate
    const hash = sha256(text.trim())
    try {
      const res = await api.checkDuplicate(hash)
      if (res.ok) {
        const { duplicate } = await res.json()
        if (duplicate) {
          setDuplicateData(duplicate)
          setPendingSubmit(true)
          return
        }
      }
    } catch {
      // Duplicate check failed (réseau) — on soumet quand même
    }

    await submitAnalysis()
  }

  // « Nouvelle analyse » repart sans campagne : un message sans rapport avec la
  // campagne ne doit pas s'y retrouver par habitude. « Ajouter un autre message »
  // garde le dossier et la campagne.
  function handleNewAnalysis(garderCampagne = false) {
    if (garderCampagne !== true) setCampagneId(null)
    if (analyseOuverte) setSearchParams({}, { replace: true })
    setResult(null)
    setAnalysisId(null)
    setCanalAnalyse(null)
    setText('')
    setChannel(null)
    setDraftRestored(false)
    setErreur('')
    clearDraft()
  }

  return (
    <div className="min-h-screen bg-page-bg">
      <Header />
      <main>
        {result ? (
          <ResultsView key={result.id ?? 'resultat'} result={result} originalText={text} analysisId={analysisId} canal={canalAnalyse}
            onNewAnalysis={handleNewAnalysis} onAjouterMessage={() => { changerCampagne(result.campagne_id ?? null); handleNewAnalysis(true) }}
            campagne={campagnes.find(c => c.id === result.campagne_id) ?? null} agence={agence} />
        ) : ouverture ? (
          <p className="text-sm text-muted text-center" role="status" style={{ padding: '48px 16px' }}>Chargement de l'analyse…</p>
        ) : loading ? (
          <AnalysisProgress />
        ) : (
          <InputView
            text={text} setText={handleSetText}
            channel={channel} setChannel={setChannel}
            onSubmit={handleSubmit}
            loading={loading}
            draftRestored={draftRestored}
            onDismissDraft={() => { setDraftRestored(false); clearDraft() }}
            fileInputRef={fileInputRef}
            onPdfImport={handlePdfImport}
            onShowTemplates={() => setShowTemplates(true)}
            onExemple={handleExemple}
            erreur={erreur}
            dossiers={dossiers}
            dossierId={dossierId}
            setDossierId={changerDossier}
            onCreerDossier={creerDossier}
            campagnes={agence?.demo ? [] : campagnesAffichees}
            campagneId={campagneId}
            setCampagneId={changerCampagne}
            onCreerCampagne={creerCampagne}
            demo={Boolean(agence?.demo)}
            creationCampagnePossible={Boolean(agence) && !agence.demo}
            creationCampagneDemandee={searchParams.get('campagne') === 'nouvelle'}
            onReessayer={submitAnalysis}
            onFermerErreur={() => setErreur('')}
          />
        )}
      </main>

      {showTemplates && (
        <TemplatesModal
          onClose={() => setShowTemplates(false)}
          onSelect={(tpl) => { handleSetText(tpl); toast.success('Modèle chargé') }}
          onExemple={handleExemple}
        />
      )}

      {duplicateData && pendingSubmit && (
        <DuplicateModal
          duplicate={duplicateData}
          onClose={() => { setDuplicateData(null); setPendingSubmit(false) }}
          onAnalyseAnyway={submitAnalysis}
        />
      )}
    </div>
  )
}
