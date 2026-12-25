import { useEffect, useRef, useState } from 'react'
import { api } from '../api'
import { lienSourceSur } from '../lib/glossaire'
import { champsACompleter, compteurSms } from '../lib/resultat'

// Assistant de l'écran de résultat (cahier des charges du 18/11/2026, § 3 et § 4.5).
// Chaque réécriture affichée ici a été revérifiée par le moteur complet côté serveur :
// le badge dit ce que cette revérification a relevé. La version n'est retenue pour le
// rapport que par l'identifiant de son échange (« Utiliser cette version »).

const PUCES = [
  { libelle: 'Plus court', reecriture: true, demande: 'Propose une version plus courte de ce message, sans perdre les mentions obligatoires.' },
  { libelle: 'Ton plus fun', reecriture: true, demande: 'Réécris ce message sur un ton plus fun et plus décalé, sans rien changer à l’offre.' },
  { libelle: 'Version SMS', reecriture: true, demande: 'Fais-en une version SMS de 160 caractères au plus, avec la mention STOP.' },
  { libelle: 'Expliquer un point', reecriture: false, demande: 'Explique-moi simplement le point le plus important relevé dans ce message.' },
]

function Sources({ sources }) {
  if (!sources?.length) return null
  return (
    <p className="text-xs text-muted" style={{ margin: 0 }}>
      Source :{' '}
      {sources.map((s, i) => {
        const url = lienSourceSur(s.source_url)
        return (
          <span key={s.reference_id ?? i}>
            {i > 0 && ' · '}
            {url ? <a href={url} target="_blank" rel="noopener noreferrer" className="underline">{s.citation}</a> : s.citation}
            {s.certitude === 'a_verifier' && ' (référence à confirmer)'}
          </span>
        )
      })}
    </p>
  )
}

function Badge({ ton, children }) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-0.5 rounded-full w-fit ${ton === 'ok' ? 'bg-ok-soft text-ok' : 'bg-warn-soft text-warn'}`}>
      {children}
    </span>
  )
}

function Reecriture({ echange, canal, choisie, onUtiliser, enChoix }) {
  const v = echange.version
  const champs = champsACompleter(v.texte)
  const chiffres = v.faits_ajoutes ?? []
  const sms = canal === 'sms' || /\bsms\b/i.test(v.demande ?? '')
  const n = compteurSms(v.texte)
  return (
    <div className="bg-page-bg border border-border rounded-xl flex flex-col gap-2" style={{ padding: '10px 12px', overflowWrap: 'anywhere' }}>
      <p className="text-sm text-text" style={{ margin: 0 }}>{echange.contenu}</p>
      <div className="bg-surface border border-border rounded-lg text-[13.5px] text-text" style={{ padding: '8px 10px', whiteSpace: 'pre-wrap' }}>
        {v.texte}
      </div>
      <span className="text-[11.5px] text-muted tabular-nums" style={{ fontFamily: 'ui-monospace, Menlo, monospace' }}>
        {n.caracteres} caractères{sms ? ` · ${n.sms} SMS` : ''}
      </span>
      {v.corrigee_auto ? (
        <>
          <Badge ton="ok">✓ Revérifiée et ajustée : {v.nb_points_corriges} point{v.nb_points_corriges > 1 ? 's' : ''} corrigé{v.nb_points_corriges > 1 ? 's' : ''}</Badge>
          {(v.changements ?? []).length > 0 && (
            <ul className="text-xs text-text flex flex-col gap-1" style={{ margin: 0, paddingLeft: 16 }}>
              {v.changements.map((c, i) => <li key={i}>{c.avant ? <><s>{c.avant}</s> → </> : null}{c.apres}</li>)}
            </ul>
          )}
        </>
      ) : v.nb_points === 0 ? (
        <Badge ton="ok">✓ Revérifiée : rien à corriger</Badge>
      ) : (
        <>
          <Badge ton="att">Revérifiée : {v.nb_points} point{v.nb_points > 1 ? 's' : ''} relevé{v.nb_points > 1 ? 's' : ''}</Badge>
          <ul className="text-xs text-text flex flex-col gap-1" style={{ margin: 0, paddingLeft: 16 }}>
            {(v.risques ?? []).map((r, i) => <li key={i}>{r.title || r.why}</li>)}
          </ul>
        </>
      )}
      {champs.length > 0 && (
        <Badge ton="att">{champs.length} champ{champs.length > 1 ? 's' : ''} à compléter : {champs.join(', ')}</Badge>
      )}
      {chiffres.length > 0 && (
        <Badge ton="att">Chiffre{chiffres.length > 1 ? 's' : ''} absent{chiffres.length > 1 ? 's' : ''} du texte d’origine : {chiffres.slice(0, 4).map(c => c.replace('.', ',')).join(', ')}</Badge>
      )}
      <Sources sources={echange.sources} />
      <button type="button" onClick={() => onUtiliser(echange)} disabled={choisie || enChoix}
        className="self-start text-[12.5px] font-semibold px-2.5 py-1 rounded-lg border border-border-strong bg-surface text-text hover:border-primary hover:text-primary disabled:opacity-60 disabled:cursor-not-allowed">
        {choisie ? 'Version choisie ✓' : 'Utiliser cette version'}
      </button>
    </div>
  )
}

export default function Assistant({ analyseId, verdict, canal, versionRetenueId, onUtiliser }) {
  const [echanges, setEchanges] = useState([])
  const [compteurs, setCompteurs] = useState({ reecritures_utilisees: 0, reecritures_max: 5, messages_utilises: 0, messages_max: 30 })
  const [chargement, setChargement] = useState(Boolean(analyseId))
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState('')
  const [saisie, setSaisie] = useState('')
  const [enChoix, setEnChoix] = useState(false)
  const fil = useRef(null)
  const numeroEnvoi = useRef(0)

  useEffect(() => {
    if (!analyseId) return
    let annule = false
    api.getAssistant(analyseId)
      .then(async r => {
        const d = await r.json().catch(() => ({}))
        if (annule) return
        if (!r.ok) { setErreur(d.error || 'Historique de l’assistant indisponible.'); return }
        setEchanges(d.echanges ?? [])
        setCompteurs(d)
      })
      .catch(() => { if (!annule) setErreur('Connexion au service impossible.') })
      .finally(() => { if (!annule) setChargement(false) })
    return () => { annule = true }
  }, [analyseId])

  useEffect(() => {
    if (fil.current) fil.current.scrollTop = fil.current.scrollHeight
  }, [echanges.length, envoi, erreur])

  const restantes = Math.max(0, compteurs.reecritures_max - compteurs.reecritures_utilisees)
  const plafondMessages = compteurs.messages_utilises >= compteurs.messages_max
  const reecriturePossible = verdict !== 'revoir'

  async function envoyer(message) {
    const m = message.trim()
    if (!m || envoi || !analyseId) return
    setEnvoi(true)
    setErreur('')
    setSaisie('')
    const temporaire = { id: `envoi-${++numeroEnvoi.current}`, role: 'utilisateur', contenu: m }
    setEchanges(l => [...l, temporaire])
    try {
      const r = await api.envoyerAssistant(analyseId, m)
      const d = await r.json().catch(() => ({}))
      if (!r.ok) {
        // Rien n'a été enregistré : on retire la demande du fil et on la rend à la saisie.
        setEchanges(l => l.filter(e => e.id !== temporaire.id))
        setSaisie(m)
        setErreur(d.error || 'L’assistant n’a pas pu répondre. Réessayez.')
        return
      }
      setEchanges(l => [...l, d.echange])
      setCompteurs(c => ({ ...c, reecritures_utilisees: d.reecritures_utilisees, reecritures_max: d.reecritures_max, messages_utilises: c.messages_utilises + 1 }))
    } catch {
      setEchanges(l => l.filter(e => e.id !== temporaire.id))
      setSaisie(m)
      setErreur('Connexion au service impossible. Votre demande est conservée ci-dessous.')
    } finally {
      setEnvoi(false)
    }
  }

  async function utiliser(echange) {
    setEnChoix(true)
    try { await onUtiliser(echange) } finally { setEnChoix(false) }
  }

  const accueil = verdict === 'revoir'
    ? 'Aucune réécriture ne rend cette offre utilisable en l’état. Je peux répondre à vos questions sur ce message et sur les règles qui s’y appliquent.'
    : verdict === 'rien'
      ? 'Le texte est prêt. Je peux le raccourcir, changer le ton, en faire un SMS, ou répondre à vos questions sur ce message.'
      : 'La version corrigée est prête. Je peux la raccourcir, changer le ton, en faire un SMS, ou répondre à vos questions sur ce message.'

  return (
    <aside aria-labelledby="t-assistant"
      className="bg-surface border border-border rounded-[14px] flex flex-col min-w-0 min-[980px]:sticky min-[980px]:top-16 min-[980px]:max-h-[calc(100vh-80px)]">
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border" style={{ padding: '14px 18px' }}>
        <h2 id="t-assistant" className="text-[13px] font-bold uppercase tracking-[.06em] text-muted" style={{ margin: 0 }}>Assistant</h2>
        {reecriturePossible && (
          <span className="text-xs text-muted tabular-nums" style={{ fontFamily: 'ui-monospace, Menlo, monospace' }}>
            {restantes > 0 ? `${restantes} réécriture${restantes > 1 ? 's' : ''} restante${restantes > 1 ? 's' : ''}` : 'Plafond atteint'}
          </span>
        )}
      </div>

      <div ref={fil} aria-live="polite" className="flex-1 overflow-y-auto flex flex-col gap-3" style={{ padding: '14px 16px', minHeight: 260 }}>
        <div className="bg-page-bg border border-border rounded-xl flex flex-col gap-2 text-sm" style={{ padding: '10px 12px' }}>
          <p style={{ margin: 0 }}>{accueil}</p>
          <p className="text-[13px] text-muted" style={{ margin: 0 }}>Chaque nouvelle version est revérifiée avant de vous être proposée.</p>
        </div>

        {chargement && <p className="text-xs text-muted" role="status" style={{ margin: 0 }}>Chargement des échanges…</p>}

        {echanges.map(e => {
          if (e.role === 'utilisateur') {
            return (
              <div key={e.id} className="self-end bg-primary text-white rounded-xl text-sm" style={{ padding: '10px 12px', maxWidth: '85%', overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}>
                {e.contenu}
              </div>
            )
          }
          if (e.type === 'reecriture' && e.version) {
            return <Reecriture key={e.id} echange={e} canal={canal} choisie={versionRetenueId === e.id} onUtiliser={utiliser} enChoix={enChoix} />
          }
          return (
            <div key={e.id} className="bg-page-bg border border-border rounded-xl flex flex-col gap-2 text-sm" style={{ padding: '10px 12px', overflowWrap: 'anywhere' }}>
              <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{e.contenu}</p>
              <Sources sources={e.sources} />
            </div>
          )
        })}

        {envoi && (
          <p role="status" className="text-sm text-muted bg-page-bg border border-border rounded-xl" style={{ margin: 0, padding: '10px 12px' }}>
            L’assistant rédige et revérifie…
          </p>
        )}
        {erreur && (
          <p role="alert" className="text-sm text-stop bg-stop-soft border border-stop/30 rounded-xl" style={{ margin: 0, padding: '10px 12px' }}>
            {erreur}
          </p>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5" style={{ padding: '10px 16px 0' }}>
        {PUCES.filter(p => reecriturePossible || !p.reecriture).map(p => (
          <button key={p.libelle} type="button" onClick={() => envoyer(p.demande)}
            disabled={envoi || plafondMessages || !analyseId || (p.reecriture && restantes <= 0)}
            className="border border-border-strong bg-surface text-text rounded-full text-[12.5px] font-semibold hover:border-primary hover:text-primary disabled:opacity-45 disabled:cursor-not-allowed"
            style={{ padding: '5px 11px' }}>
            {p.libelle}
          </button>
        ))}
      </div>
      {reecriturePossible && (
        <p className="text-[11.5px] text-muted tabular-nums" style={{ margin: 0, padding: '6px 16px 0', fontFamily: 'ui-monospace, Menlo, monospace' }}>
          Réécritures : {compteurs.reecritures_utilisees} sur {compteurs.reecritures_max}
        </p>
      )}
      {reecriturePossible && restantes <= 0 && (
        <p className="text-xs text-muted" style={{ margin: 0, padding: '6px 16px 0' }}>
          Vous avez utilisé les {compteurs.reecritures_max} réécritures de ce message. Repartez de la version corrigée, ou lancez une nouvelle analyse.
        </p>
      )}
      {plafondMessages && (
        <p className="text-xs text-muted" style={{ margin: 0, padding: '6px 16px 0' }}>
          Cette analyse a atteint {compteurs.messages_max} messages. Lancez une nouvelle analyse pour continuer.
        </p>
      )}

      <form className="flex gap-2 border-t border-border" style={{ padding: '12px 16px 14px', marginTop: 10 }}
        onSubmit={e => { e.preventDefault(); envoyer(saisie) }}>
        <textarea value={saisie} onChange={e => setSaisie(e.target.value.slice(0, 1000))}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); envoyer(saisie) } }}
          aria-label="Votre question ou votre demande de modification"
          placeholder="Posez une question ou demandez une modification…"
          disabled={plafondMessages || !analyseId}
          className="flex-1 min-w-0 resize-none border border-border-strong rounded-[10px] text-sm bg-surface text-text"
          style={{ padding: '9px 11px', height: 42, fontFamily: 'inherit' }} />
        <button type="submit" disabled={envoi || !saisie.trim() || plafondMessages || !analyseId}
          className="bg-primary text-white rounded-[10px] text-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
          style={{ padding: '9px 14px' }}>
          Envoyer
        </button>
      </form>
    </aside>
  )
}
