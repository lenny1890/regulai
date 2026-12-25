import { Router } from 'express'
import { requireAuth } from '../middleware/auth.js'
import { pool, query } from '../db.js'
import { estUuid } from '../lib/validation.js'
import { estCompteDemo, reserverAppelDemo, MESSAGE_QUOTA_DEMO } from '../lib/demo.js'
import { repondreErreurModele } from '../lib/erreursModele.js'
import { analyseAvecClaude, assistantAvecClaude } from '../services/analyseClaude.js'
import { sourceDe } from '../services/referentiel.js'
import { verdictDe, JOINTURE_VERSION_RETENUE, COLONNES_VERSION_RETENUE } from '../services/resultat.js'
import { faitsAjoutes } from '../../../frontend/src/lib/faitsAjoutes.js'

// Assistant de l'écran de résultat (docs/plans/2026-11-18-ecran-resultat.md, § 3).
//
// Deux garanties :
// - aucune réécriture n'arrive à l'utilisateur sans être passée par le moteur complet
//   (analyseAvecClaude) et par le contrôle des chiffres ajoutés (faitsAjoutes) ;
// - la version retenue pour le rapport est désignée par l'identifiant d'un échange déjà
//   revérifié, jamais par un texte envoyé par le navigateur.
// Toutes les requêtes sont filtrées par user_id : l'analyse d'un autre compte répond 404.
export const assistantRouter = Router()

const MAX_REECRITURES = 5
// Démonstration : chaque réécriture coûte deux appels au modèle.
const MAX_REECRITURES_DEMO = 2
const MAX_MESSAGES = 30
const MESSAGE_MAX = 1000
const NB_ECHANGES_CONTEXTE = 6
const VERSION_MAX = 10000
const MAX_SOURCES = 5
// L'appel de l'assistant est plafonné à 40 s ; la revérification dispose du reste du
// budget de la fonction (120 s), avec une marge.
const REVERIFICATION_TIMEOUT_MS = 70000

function identifiantValide(req, res) {
  if (!estUuid(req.params.id)) {
    res.status(400).json({ error: 'Identifiant invalide' })
    return false
  }
  return true
}

async function chargerAnalyse(id, userId) {
  const r = await query(
    `SELECT a.id, a.channel, a.input_text, a.corrected_text, a.corrected_version_possible, a.verdict,
            a.risks_json, a.verifications_hors_texte, a.version_retenue_echange_id, ${COLONNES_VERSION_RETENUE}
       FROM analyses a
       ${JOINTURE_VERSION_RETENUE}
      WHERE a.id = $1 AND a.user_id = $2`,
    [id, userId]
  )
  return r.rows[0] ?? null
}

async function compter(executer, analyseId, userId) {
  const r = await executer(
    `SELECT COUNT(*) FILTER (WHERE role = 'assistant' AND type = 'reecriture')::int AS reecritures,
            COUNT(*) FILTER (WHERE role = 'utilisateur')::int AS messages
       FROM assistant_echanges WHERE analyse_id = $1 AND user_id = $2`,
    [analyseId, userId]
  )
  return r.rows[0]
}

function formaterEchange(e) {
  const v = e.version_json ?? {}
  const estReecriture = e.role === 'assistant' && e.type === 'reecriture'
  return {
    id: e.id,
    role: e.role,
    type: e.type,
    contenu: e.contenu,
    created_at: e.created_at,
    sources: e.role === 'assistant' && Array.isArray(v.sources) ? v.sources : [],
    version: estReecriture
      ? {
          texte: v.texte ?? '',
          demande: v.demande ?? '',
          verdict: v.verdict ?? null,
          changements: v.changements ?? [],
          risques: v.risques ?? [],
          nb_points: v.nb_points ?? 0,
          corrigee_auto: Boolean(v.corrigee_auto),
          nb_points_corriges: v.nb_points_corriges ?? 0,
          texte_assistant: v.texte_assistant ?? null,
          faits_ajoutes: v.faits_ajoutes ?? [],
        }
      : null,
  }
}

function liste(v) {
  return Array.isArray(v) ? v : []
}

// Le contexte de l'appel : ce que l'assistant doit savoir de CE message, et rien d'autre.
function construireContexte({ analyse, versionActuelle, echanges, message, reecrituresRestantes }) {
  const risques = liste(analyse.risks_json)
  const questions = liste(analyse.verifications_hors_texte)
    .map(q => (typeof q === 'string' ? q : q?.question ?? q?.label ?? ''))
    .filter(Boolean)
  const bloc = t => `<<<\n${t}\n>>>`
  const lignes = [
    `CANAL : ${analyse.channel}`,
    '',
    "TEXTE D'ORIGINE :",
    bloc(analyse.input_text ?? ''),
    '',
    versionActuelle
      ? `VERSION ACTUELLE (celle que l'utilisateur prévoit d'envoyer) :\n${bloc(versionActuelle)}`
      : "VERSION ACTUELLE : aucune. Le contrôle a conclu qu'aucune réécriture ne suffit : c'est l'offre qui doit changer. Ne propose pas de réécriture.",
    '',
    'POINTS RELEVÉS PAR LE CONTRÔLE :',
    risques.length
      ? risques.map(r => `- [${r.severity ?? 'medium'}] ${r.title ?? ''}${r.why ? ` : ${r.why}` : ''}${r.reference_id ? ` (identifiant : ${r.reference_id})` : ''}`).join('\n')
      : '- aucun',
    '',
    'QUESTIONS À FAIRE CONFIRMER PAR LE CLIENT :',
    questions.length ? questions.map(q => `- ${q}`).join('\n') : '- aucune',
    '',
    `RÉÉCRITURES RESTANTES : ${reecrituresRestantes}`,
  ]
  if (echanges.length) {
    lignes.push('', 'DERNIERS ÉCHANGES :')
    for (const e of echanges) {
      if (e.role === 'utilisateur') lignes.push(`Utilisateur : ${e.contenu}`)
      else {
        lignes.push(`Assistant : ${e.contenu}`)
        if (e.type === 'reecriture' && e.version_json?.texte) lignes.push(`[version proposée]\n${bloc(e.version_json.texte)}`)
      }
    }
  }
  lignes.push('', "DEMANDE DE L'UTILISATEUR :", bloc(message))
  return lignes.join('\n')
}

// Le modèle ne cite jamais une règle : il renvoie des identifiants, que le serveur
// résout. Un identifiant inconnu est retiré, jamais affiché.
function resoudreSources(ids) {
  const vus = new Set()
  const sources = []
  for (const id of liste(ids)) {
    if (typeof id !== 'string' || vus.has(id)) continue
    vus.add(id)
    const s = sourceDe(id)
    if (s) sources.push(s)
    if (sources.length >= MAX_SOURCES) break
  }
  return sources
}

assistantRouter.get('/analyses/:id/assistant', requireAuth, async (req, res) => {
  if (!identifiantValide(req, res)) return
  try {
    const analyse = await chargerAnalyse(req.params.id, req.userId)
    if (!analyse) return res.status(404).json({ error: 'Analyse introuvable' })
    const [r, n, demo] = await Promise.all([
      query(
        `SELECT id, role, type, contenu, version_json, created_at FROM assistant_echanges
          WHERE analyse_id = $1 AND user_id = $2 ORDER BY created_at, id`,
        [analyse.id, req.userId]
      ),
      compter(query, analyse.id, req.userId),
      estCompteDemo(req.userId),
    ])
    res.json({
      echanges: r.rows.map(formaterEchange),
      reecritures_utilisees: n.reecritures,
      reecritures_max: demo ? MAX_REECRITURES_DEMO : MAX_REECRITURES,
      messages_utilises: n.messages,
      messages_max: MAX_MESSAGES,
      version_retenue_echange_id: analyse.version_retenue_json ? analyse.version_retenue_echange_id : null,
    })
  } catch (err) {
    console.error('[assistant] historique :', err.message)
    res.status(500).json({ error: "Impossible de charger l'historique de l'assistant" })
  }
})

assistantRouter.post('/analyses/:id/assistant', requireAuth, async (req, res) => {
  if (!identifiantValide(req, res)) return
  const message = typeof req.body?.message === 'string' ? req.body.message.trim() : ''
  if (message.length < 1 || message.length > MESSAGE_MAX) {
    return res.status(400).json({ error: `Message invalide (1 à ${MESSAGE_MAX.toLocaleString('fr-FR')} caractères)` })
  }

  try {
    const analyse = await chargerAnalyse(req.params.id, req.userId)
    if (!analyse) return res.status(404).json({ error: 'Analyse introuvable' })
    const demo = await estCompteDemo(req.userId)
    const max = demo ? MAX_REECRITURES_DEMO : MAX_REECRITURES

    // Contrôle avant l'appel au modèle : rien n'est dépensé pour une demande refusée.
    const avant = await compter(query, analyse.id, req.userId)
    if (avant.messages >= MAX_MESSAGES) {
      return res.status(409).json({ error: `Cette analyse a atteint ${MAX_MESSAGES} messages. Lancez une nouvelle analyse pour continuer.` })
    }
    const recents = await query(
      `SELECT role, type, contenu, version_json FROM assistant_echanges
        WHERE analyse_id = $1 AND user_id = $2 ORDER BY created_at DESC, id DESC LIMIT ${NB_ECHANGES_CONTEXTE}`,
      [analyse.id, req.userId]
    )
    const versionActuelle = analyse.version_retenue_json?.texte
      ?? (analyse.corrected_version_possible === false ? null : (analyse.corrected_text ?? analyse.input_text))

    if (demo && !(await reserverAppelDemo())) return res.status(429).json({ error: MESSAGE_QUOTA_DEMO })
    const brut = await assistantAvecClaude(analyse.channel, construireContexte({
      analyse,
      versionActuelle,
      echanges: recents.rows.reverse(),
      message,
      reecrituresRestantes: Math.max(0, max - avant.reecritures),
    }))

    const texte = typeof brut.texte === 'string' ? brut.texte.trim().slice(0, 4000) : ''
    const version = typeof brut.version === 'string' ? brut.version.trim() : ''
    const type = brut.type === 'reecriture' && version ? 'reecriture' : 'reponse'
    if (!texte && type === 'reponse') throw new Error('ANALYSE_ILLISIBLE')
    if (version.length > VERSION_MAX) throw new Error('ANALYSE_ILLISIBLE')
    const sources = resoudreSources(brut.reference_ids)

    let versionJson = { sources }
    if (type === 'reecriture') {
      if (avant.reecritures >= max) {
        return res.status(409).json({ error: `Vous avez utilisé les ${max} réécritures de ce message. Repartez de la version corrigée, ou lancez une nouvelle analyse.` })
      }
      // La nouvelle version repasse par le moteur complet, comme un texte neuf : c'est un
      // second appel au modèle, compté lui aussi.
      if (demo && !(await reserverAppelDemo())) return res.status(429).json({ error: MESSAGE_QUOTA_DEMO })
      const reverif = await analyseAvecClaude(version, analyse.channel, { timeoutMs: REVERIFICATION_TIMEOUT_MS })
      const risques = liste(reverif.risks)
      // Si la revérification relève des points et sait les corriger, c'est sa version
      // corrigée qui est proposée : le marketeur reçoit un texte prêt à copier, pas une
      // liste de problèmes (constaté le 18/11/2026 : « plus fun » remettait « -70 % sur
      // TOUT le site »). La réécriture brute de l'assistant est gardée pour mémoire.
      const corrigeeAuto = risques.length > 0 && reverif.corrected_version_possible !== false && Boolean(reverif.corrected_text)
      const texteFinal = corrigeeAuto ? reverif.corrected_text : version
      versionJson = {
        texte: texteFinal,
        texte_assistant: corrigeeAuto ? version : undefined,
        corrigee_auto: corrigeeAuto,
        demande: message.slice(0, 120),
        verdict: corrigeeAuto ? 'corriger' : verdictDe({ corrected_version_possible: reverif.corrected_version_possible, risks: risques }),
        changements: liste(reverif.changements),
        risques,
        verifications_hors_texte: liste(reverif.verifications_hors_texte),
        nb_points: corrigeeAuto ? 0 : risques.length,
        nb_points_corriges: corrigeeAuto ? risques.length : 0,
        faits_ajoutes: faitsAjoutes(analyse.input_text, texteFinal),
        prompt_version: reverif.prompt_version ?? null,
        texte_tronque: Boolean(reverif.texte_tronque),
        sources,
      }
    }

    // Enregistrement : le compteur n'augmente que si tout a réussi. La ligne de l'analyse
    // est verrouillée : deux demandes simultanées ne dépassent pas le plafond.
    const client = await pool.connect()
    let ligne
    let apres
    try {
      await client.query('BEGIN')
      await client.query('SELECT 1 FROM analyses WHERE id = $1 AND user_id = $2 FOR UPDATE', [analyse.id, req.userId])
      const n = await compter((t, p) => client.query(t, p), analyse.id, req.userId)
      if (n.messages >= MAX_MESSAGES || (type === 'reecriture' && n.reecritures >= max)) {
        await client.query('ROLLBACK')
        return res.status(409).json({ error: 'Plafond atteint pour cette analyse pendant la rédaction de la réponse.' })
      }
      // clock_timestamp() et non NOW() : dans une transaction, NOW() est figé et les deux
      // lignes auraient la même date, donc un ordre d'affichage indéterminé.
      await client.query(
        `INSERT INTO assistant_echanges (user_id, analyse_id, role, type, contenu, created_at)
         VALUES ($1, $2, 'utilisateur', $3, $4, clock_timestamp())`,
        [req.userId, analyse.id, type, message]
      )
      const ins = await client.query(
        `INSERT INTO assistant_echanges (user_id, analyse_id, role, type, contenu, version_json, created_at)
         VALUES ($1, $2, 'assistant', $3, $4, $5, clock_timestamp())
         RETURNING id, role, type, contenu, version_json, created_at`,
        [req.userId, analyse.id, type, texte || 'Voici une nouvelle version.', JSON.stringify(versionJson)]
      )
      await client.query('COMMIT')
      ligne = ins.rows[0]
      apres = n.reecritures + (type === 'reecriture' ? 1 : 0)
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {})
      throw err
    } finally {
      client.release()
    }

    res.json({ echange: formaterEchange(ligne), reecritures_utilisees: apres, reecritures_max: max })
  } catch (err) {
    if (repondreErreurModele(err, res)) return
    console.error('[assistant] :', err.message)
    res.status(500).json({ error: "L'assistant n'a pas pu répondre. Réessayez." })
  }
})

assistantRouter.post('/analyses/:id/version-retenue', requireAuth, async (req, res) => {
  if (!identifiantValide(req, res)) return
  // Seul un identifiant d'échange est lu : un texte envoyé par le navigateur n'est jamais retenu.
  const echangeId = req.body?.echange_id
  if (echangeId !== null && !estUuid(echangeId)) {
    return res.status(400).json({ error: 'Version invalide' })
  }
  try {
    if (await estCompteDemo(req.userId)) {
      return res.status(403).json({ error: 'Démonstration : le choix de la version du rapport est réservé aux comptes personnels.' })
    }
    if (echangeId === null) {
      const r = await query(
        'UPDATE analyses SET version_retenue_echange_id = NULL WHERE id = $1 AND user_id = $2 RETURNING id',
        [req.params.id, req.userId]
      )
      if (!r.rows[0]) return res.status(404).json({ error: 'Analyse introuvable' })
      return res.json({ version_retenue: null })
    }
    // L'échange doit être une réécriture de l'assistant, de CETTE analyse, de CE compte.
    const r = await query(
      `UPDATE analyses a SET version_retenue_echange_id = e.id
         FROM assistant_echanges e
        WHERE a.id = $1 AND a.user_id = $2
          AND e.id = $3 AND e.analyse_id = a.id AND e.user_id = a.user_id
          AND e.role = 'assistant' AND e.type = 'reecriture'
        RETURNING e.id, e.version_json`,
      [req.params.id, req.userId, echangeId]
    )
    if (!r.rows[0]) {
      const existe = await query('SELECT 1 FROM analyses WHERE id = $1 AND user_id = $2', [req.params.id, req.userId])
      return res.status(404).json({ error: existe.rows[0] ? 'Version introuvable pour cette analyse' : 'Analyse introuvable' })
    }
    res.json({ version_retenue: { echange_id: r.rows[0].id, ...r.rows[0].version_json } })
  } catch (err) {
    console.error('[assistant] version retenue :', err.message)
    res.status(500).json({ error: "La version n'a pas pu être enregistrée. Réessayez." })
  }
})
