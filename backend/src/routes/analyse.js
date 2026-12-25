import { Router } from 'express'
import { createHash } from 'crypto'
import { requireAuth } from '../middleware/auth.js'
import { checkQuota } from '../middleware/quota.js'
import { analyseAvecClaude } from '../services/analyseClaude.js'
import { pool, query } from '../db.js'
import { estUuid } from '../lib/validation.js'
import { estCompteDemo } from '../lib/demo.js'
import { repondreErreurModele } from '../lib/erreursModele.js'
import { verdictDe, formaterAnalyse, JOINTURE_VERSION_RETENUE, COLONNES_VERSION_RETENUE } from '../services/resultat.js'

export const analyseRouter = Router()

const VALID_CHANNELS = ['email', 'sms', 'push', 'social', 'influenceur', 'landing', 'publicite', 'formulaire', 'script', 'autre']

function validateAnalyseInput(req, res, next) {
  const { text, channel } = req.body
  if (!text?.trim()) return res.status(400).json({ error: 'Texte vide' })
  if (text.trim().length < 10) return res.status(400).json({ error: 'Texte trop court (minimum 10 caractères)' })
  if (text.trim().length > 10000) return res.status(400).json({ error: 'Texte trop long (maximum 10 000 caractères)' })
  if (!VALID_CHANNELS.includes(channel)) {
    return res.status(400).json({ error: 'Type de contenu invalide' })
  }
  const { client_id } = req.body
  if (client_id != null && !estUuid(client_id)) {
    return res.status(400).json({ error: 'Dossier client invalide' })
  }
  const { campagne_id } = req.body
  if (campagne_id != null && !estUuid(campagne_id)) {
    return res.status(400).json({ error: 'Campagne invalide' })
  }
  next()
}

// Le dossier doit appartenir au compte qui analyse. Sans ce contrôle, un
// identifiant forgé rangerait une analyse dans le dossier d'une autre agence.
async function verifierDossier(req, res, next) {
  const { client_id } = req.body
  if (client_id == null) return next()
  try {
    const r = await query('SELECT nom FROM clients WHERE id = $1 AND user_id = $2', [client_id, req.userId])
    if (!r.rows[0]) return res.status(404).json({ error: 'Dossier client introuvable' })
    req.clientNom = r.rows[0].nom
    next()
  } catch (err) {
    console.error('[analyse] vérification du dossier :', err.message)
    res.status(500).json({ error: 'Erreur serveur' })
  }
}

// Même contrôle pour la campagne, avant tout appel au modèle. Une campagne qui
// porte un dossier client le transmet à l'analyse quand la requête n'en précise pas :
// le rapport de campagne porte ainsi le nom du bon client sans double saisie.
async function verifierCampagne(req, res, next) {
  const { campagne_id } = req.body
  if (campagne_id == null) return next()
  try {
    const r = await query(
      `SELECT c.client_id, cl.nom AS client_nom
         FROM campagnes c
         LEFT JOIN clients cl ON cl.id = c.client_id AND cl.user_id = c.user_id
        WHERE c.id = $1 AND c.user_id = $2`,
      [campagne_id, req.userId]
    )
    if (!r.rows[0]) return res.status(404).json({ error: 'Campagne introuvable' })
    // Un rapport de campagne est établi pour UN client : un message d'un autre dossier
    // y figurerait sous le nom d'un client qui n'est pas le sien.
    if (req.body.client_id != null && r.rows[0].client_id && req.body.client_id !== r.rows[0].client_id) {
      return res.status(409).json({ error: "Cette campagne appartient au dossier d'un autre client" })
    }
    // Compte de démonstration : ses campagnes sont vues et imprimées par tous les
    // visiteurs. Un texte saisi par l'un finirait dans le rapport des suivants.
    if (await estCompteDemo(req.userId)) {
      return res.status(403).json({ error: 'Démonstration : la campagne d’exemple est en lecture seule. Analysez votre message hors campagne.' })
    }
    if (req.body.client_id == null && r.rows[0].client_id) {
      req.clientIdHerite = r.rows[0].client_id
      req.clientNom = r.rows[0].client_nom
    }
    next()
  } catch (err) {
    console.error('[analyse] vérification de la campagne :', err.message)
    res.status(500).json({ error: 'Erreur serveur' })
  }
}

analyseRouter.post('/analyse', requireAuth, validateAnalyseInput, verifierDossier, verifierCampagne, checkQuota, async (req, res) => {
  const { text, channel } = req.body
  const clientId = req.body.client_id ?? req.clientIdHerite ?? null
  const campagneId = req.body.campagne_id ?? null
  const textHash = createHash('sha256').update(text.trim()).digest('hex')

  try {
    const result = await analyseAvecClaude(text.trim(), channel)
    // Calculé ici, depuis les seuls champs qui le fondent : un « verdict » écrit par le
    // modèle ne serait jamais repris.
    result.verdict = verdictDe({ corrected_version_possible: result.corrected_version_possible, risks: result.risks })
    if (!Array.isArray(result.changements)) result.changements = []

    // Bug 1 : le helper query() prend un client du pool et le relâche à chaque appel,
    // donc BEGIN/UPDATE/INSERT/COMMIT partaient sur des connexions différentes.
    // La transaction doit tenir sur UN SEUL client, du BEGIN au COMMIT.
    const client = await pool.connect()
    let insere = null
    try {
      await client.query('BEGIN')
      await client.query(
        'UPDATE users SET analyses_count_month = analyses_count_month + 1 WHERE id = $1',
        [req.userId]
      )
      const ins = await client.query(
        `INSERT INTO analyses
          (user_id, channel, input_text, score, confidence_analyse, prompt_version, risks_json,
           corrected_text, headline, corrected_version_possible, unfixable_reasons, recommendations,
           sanctions, modifications, verifications_hors_texte, text_hash, client_id, campagne_id,
           verdict, changements_json)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,
                 (SELECT id FROM clients WHERE id = $17 AND user_id = $1),
                 (SELECT id FROM campagnes WHERE id = $18 AND user_id = $1),
                 $19, $20)
         RETURNING id, created_at, client_id, campagne_id`,
        [
          req.userId, channel, text.trim(), result.score,
          result.confidence_analyse ?? null,
          result.prompt_version ?? null,
          JSON.stringify(result.risks ?? []),
          result.corrected_text ?? null,
          result.headline ?? null,
          result.corrected_version_possible ?? true,
          JSON.stringify(result.unfixable_reasons ?? null),
          JSON.stringify(result.recommendations ?? []),
          // Les sanctions sont désormais portées par chaque risque, depuis le
          // référentiel. La colonne est conservée pour l'historique existant.
          JSON.stringify([]),
          JSON.stringify(result.modifications ?? []),
          JSON.stringify(result.verifications_hors_texte ?? []),
          textHash,
          clientId,
          campagneId,
          result.verdict,
          JSON.stringify(result.changements),
        ]
      )
      insere = ins.rows[0]
      await client.query('COMMIT')
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {})
      throw err
    } finally {
      client.release()
    }

    // L'identifiant et la date servent de référence au rapport de diligence.
    res.json({
      ...result,
      id: insere?.id ?? null,
      created_at: insere?.created_at ?? null,
      // Le dossier a pu être supprimé pendant l'analyse (plusieurs dizaines de
      // secondes) : l'analyse est alors conservée sans dossier plutôt que perdue.
      client_id: insere?.client_id ?? null,
      client_nom: insere?.client_id ? (req.clientNom ?? null) : null,
      // Idem pour la campagne : supprimée pendant l'analyse, elle ne bloque pas l'enregistrement.
      campagne_id: insere?.campagne_id ?? null,
      text_hash: textHash,
      version_retenue: null,
    })
  } catch (err) {
    if (repondreErreurModele(err, res)) return
    console.error('Erreur analyse:', err.message)
    res.status(500).json({ error: "Erreur lors de l'analyse" })
  }
})

// Vérification de doublon avant analyse
analyseRouter.post('/analyse/check-duplicate', requireAuth, async (req, res) => {
  const { text_hash } = req.body
  if (!text_hash) return res.status(400).json({ error: 'text_hash requis' })
  try {
    const result = await query(
      `SELECT id, headline, created_at, verdict, corrected_version_possible, risks_json FROM analyses
       WHERE user_id = $1 AND text_hash = $2
       ORDER BY created_at DESC LIMIT 1`,
      [req.userId, text_hash]
    )
    const d = result.rows[0]
    // Le score n'est plus affiché nulle part : on renvoie le verdict.
    res.json({ duplicate: d ? { id: d.id, headline: d.headline, created_at: d.created_at, verdict: verdictDe(d) } : null })
  } catch (err) {
    console.error('[analyse] doublon :', err.message)
    res.status(500).json({ error: 'Erreur serveur' })
  }
})

// Approbation d'une analyse (score >= 80)
analyseRouter.post('/analyses/:id/approve', requireAuth, async (req, res) => {
  if (!estUuid(req.params.id)) return res.status(400).json({ error: 'Identifiant invalide' })
  try {
    const result = await query(
      `UPDATE analyses SET is_approved = true
       WHERE id = $1 AND user_id = $2 AND score >= 80
       RETURNING id, is_approved, score`,
      [req.params.id, req.userId]
    )
    if (!result.rows[0]) {
      return res.status(400).json({ error: 'Analyse introuvable ou score insuffisant (< 80)' })
    }
    res.json(result.rows[0])
  } catch {
    res.status(500).json({ error: 'Erreur serveur' })
  }
})

analyseRouter.get('/analyses', requireAuth, async (req, res) => {
  const { client_id } = req.query
  if (client_id != null && client_id !== 'aucun' && !estUuid(client_id)) {
    return res.status(400).json({ error: 'Dossier client invalide' })
  }
  try {
    const params = [req.userId]
    let filtre = ''
    if (client_id === 'aucun') filtre = 'AND a.client_id IS NULL'
    else if (client_id) { params.push(client_id); filtre = 'AND a.client_id = $2' }
    const result = await query(
      `SELECT a.id, a.channel, a.score, a.headline, a.risks_json, a.is_approved, a.created_at,
              a.verdict, a.corrected_version_possible, a.client_id, c.nom AS client_nom, d.statut AS diligence_statut
         FROM analyses a
         LEFT JOIN clients c ON c.id = a.client_id AND c.user_id = a.user_id
         LEFT JOIN diligences d ON d.analyse_id = a.id AND d.user_id = a.user_id
        WHERE a.user_id = $1 ${filtre}
        ORDER BY a.created_at DESC LIMIT 50`,
      params
    )
    res.json(result.rows.map(l => ({ ...l, verdict: verdictDe(l) })))
  } catch (err) {
    console.error('[analyse] liste :', err.message)
    res.status(500).json({ error: 'Erreur serveur' })
  }
})

analyseRouter.get('/analyses/:id', requireAuth, async (req, res) => {
  try {
    if (!estUuid(req.params.id)) return res.status(400).json({ error: 'Identifiant invalide' })
    const result = await query(
      `SELECT a.*, c.nom AS client_nom, ${COLONNES_VERSION_RETENUE}
         FROM analyses a
         LEFT JOIN clients c ON c.id = a.client_id AND c.user_id = a.user_id
         ${JOINTURE_VERSION_RETENUE}
        WHERE a.id = $1 AND a.user_id = $2`,
      [req.params.id, req.userId]
    )
    if (!result.rows[0]) return res.status(404).json({ error: 'Analyse introuvable' })
    res.json(formaterAnalyse(result.rows[0]))
  } catch (err) {
    console.error('[analyse] lecture :', err.message)
    res.status(500).json({ error: 'Erreur serveur' })
  }
})

// Templates par industrie
analyseRouter.get('/templates', requireAuth, async (req, res) => {
  try {
    const result = await query(
      'SELECT id, name, industry, description, template_text, is_compliant FROM industry_templates ORDER BY industry, name'
    )
    res.json(result.rows)
  } catch {
    res.status(500).json({ error: 'Erreur serveur' })
  }
})
