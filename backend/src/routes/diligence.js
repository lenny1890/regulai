import { Router } from 'express'
import { requireAuth } from '../middleware/auth.js'
import { query } from '../db.js'
import { estUuid } from '../lib/validation.js'
import { refuserCompteDemo } from '../lib/demo.js'
import {
  GRILLE_VERSION, DECISIONS, grillePublique, validerReponses, evaluerDiligence,
} from '../services/grilleDiligence.js'

// Dossier de diligence d'une campagne (idée A2). Toutes les requêtes passent par
// l'analyse, filtrée par compte : un dossier n'est jamais lisible ni modifiable
// depuis un autre compte, même avec un identifiant forgé.
export const diligenceRouter = Router()

// Le compte de démonstration est partagé : ce qu'un visiteur enregistrerait (pièces,
// emplacements, notes de décision) serait vu par tous les suivants. Il passe par
// POST /diligence/evaluer, qui calcule sans rien enregistrer.
const demoLectureSeule = refuserCompteDemo(
  "Compte de démonstration : le dossier est calculé mais pas enregistré. Créez un compte pour conserver vos dossiers."
)

async function analyseDuCompte(id, userId) {
  const r = await query(
    `SELECT a.id, a.channel, a.score, a.headline, a.created_at, a.client_id, c.nom AS client_nom
       FROM analyses a LEFT JOIN clients c ON c.id = a.client_id AND c.user_id = a.user_id
      WHERE a.id = $1 AND a.user_id = $2`,
    [id, userId]
  )
  return r.rows[0] ?? null
}

async function risquesDuFormulaire(formulaireId, userId) {
  if (!formulaireId) return { formulaire: null, risques: null }
  const r = await query(
    `SELECT id, score, headline, created_at, risks_json FROM analyses
      WHERE id = $1 AND user_id = $2 AND channel = 'formulaire'`,
    [formulaireId, userId]
  )
  const f = r.rows[0]
  if (!f) return { formulaire: null, risques: null }
  const { risks_json, ...resume } = f
  return { formulaire: resume, risques: risks_json }
}

// Réponse complète, réutilisée par toutes les routes : le dossier, son évaluation
// recalculée, et le formulaire rattaché. L'évaluation est toujours recalculée à la
// lecture : la grille ou les règles peuvent avoir évolué depuis l'enregistrement.
async function dossierComplet(analyse, userId) {
  const r = await query('SELECT * FROM diligences WHERE analyse_id = $1 AND user_id = $2', [analyse.id, userId])
  const d = r.rows[0] ?? null
  if (!d) return { analyse, diligence: null, evaluation: null, formulaire: null }
  const { formulaire, risques } = await risquesDuFormulaire(d.formulaire_analyse_id, userId)
  return { analyse, diligence: d, evaluation: evaluerDiligence(d.segment, d.reponses, risques), formulaire }
}

function paramValide(req, res) {
  if (!estUuid(req.params.id)) {
    res.status(400).json({ error: 'Identifiant invalide' })
    return false
  }
  return true
}

diligenceRouter.get('/diligence/grille', requireAuth, (_req, res) => {
  res.json(grillePublique())
})

// Évaluation sans enregistrement : même validation et même calcul que le PUT.
diligenceRouter.post('/diligence/evaluer', requireAuth, async (req, res) => {
  const { segment, reponses, formulaire_analyse_id } = req.body ?? {}
  const v = validerReponses(segment, reponses)
  if (v.erreur) return res.status(400).json({ error: v.erreur })
  if (formulaire_analyse_id != null && !estUuid(formulaire_analyse_id)) {
    return res.status(400).json({ error: 'Formulaire rattaché invalide' })
  }
  try {
    const { formulaire, risques } = await risquesDuFormulaire(formulaire_analyse_id, req.userId)
    if (formulaire_analyse_id && !formulaire) return res.status(404).json({ error: 'Formulaire introuvable dans vos analyses' })
    res.json({ evaluation: evaluerDiligence(segment, v.reponses, risques), formulaire })
  } catch (err) {
    console.error('[diligence] évaluation :', err.message)
    res.status(500).json({ error: 'Erreur serveur' })
  }
})

diligenceRouter.get('/analyses/:id/diligence', requireAuth, async (req, res) => {
  if (!paramValide(req, res)) return
  try {
    const analyse = await analyseDuCompte(req.params.id, req.userId)
    if (!analyse) return res.status(404).json({ error: 'Analyse introuvable' })
    res.json(await dossierComplet(analyse, req.userId))
  } catch (err) {
    console.error('[diligence] lecture :', err.message)
    res.status(500).json({ error: 'Erreur serveur' })
  }
})

diligenceRouter.put('/analyses/:id/diligence', requireAuth, demoLectureSeule, async (req, res) => {
  if (!paramValide(req, res)) return
  const { segment, reponses, formulaire_analyse_id } = req.body ?? {}
  const v = validerReponses(segment, reponses)
  if (v.erreur) return res.status(400).json({ error: v.erreur })
  if (formulaire_analyse_id != null && !estUuid(formulaire_analyse_id)) {
    return res.status(400).json({ error: 'Formulaire rattaché invalide' })
  }
  try {
    const analyse = await analyseDuCompte(req.params.id, req.userId)
    if (!analyse) return res.status(404).json({ error: 'Analyse introuvable' })
    if (analyse.channel === 'formulaire') {
      return res.status(400).json({ error: "Un formulaire de collecte est une pièce du dossier, pas une campagne : rattachez-le à la campagne concernée." })
    }
    // Le formulaire rattaché doit être une analyse « formulaire » du MÊME compte.
    let risques = null
    if (formulaire_analyse_id) {
      const f = await risquesDuFormulaire(formulaire_analyse_id, req.userId)
      if (!f.formulaire) return res.status(404).json({ error: 'Formulaire introuvable dans vos analyses' })
      risques = f.risques
    }
    const evaluation = evaluerDiligence(segment, v.reponses, risques)
    await query(
      `INSERT INTO diligences (user_id, analyse_id, grille_version, segment, reponses, statut, formulaire_analyse_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (analyse_id) DO UPDATE SET
         grille_version = EXCLUDED.grille_version, segment = EXCLUDED.segment,
         reponses = EXCLUDED.reponses, statut = EXCLUDED.statut,
         formulaire_analyse_id = EXCLUDED.formulaire_analyse_id, updated_at = NOW()
       WHERE diligences.user_id = EXCLUDED.user_id`,
      [req.userId, analyse.id, GRILLE_VERSION, segment, JSON.stringify(v.reponses), evaluation.statut, formulaire_analyse_id ?? null]
    )
    res.json(await dossierComplet(analyse, req.userId))
  } catch (err) {
    console.error('[diligence] enregistrement :', err.message)
    res.status(500).json({ error: 'Erreur serveur' })
  }
})

// L'agence a envoyé elle-même l'alerte à son client (RegulAI ne l'envoie pas).
diligenceRouter.post('/analyses/:id/diligence/alerte', requireAuth, demoLectureSeule, async (req, res) => {
  if (!paramValide(req, res)) return
  try {
    const analyse = await analyseDuCompte(req.params.id, req.userId)
    if (!analyse) return res.status(404).json({ error: 'Analyse introuvable' })
    const r = await query(
      `UPDATE diligences SET alerte_envoyee_le = NOW(), updated_at = NOW()
        WHERE analyse_id = $1 AND user_id = $2 RETURNING id`,
      [analyse.id, req.userId]
    )
    if (!r.rows[0]) return res.status(409).json({ error: "Constituez d'abord le dossier avant d'enregistrer l'alerte" })
    res.json(await dossierComplet(analyse, req.userId))
  } catch (err) {
    console.error('[diligence] alerte :', err.message)
    res.status(500).json({ error: 'Erreur serveur' })
  }
})

diligenceRouter.post('/analyses/:id/diligence/decision', requireAuth, demoLectureSeule, async (req, res) => {
  if (!paramValide(req, res)) return
  const { decision, note } = req.body ?? {}
  if (!Object.hasOwn(DECISIONS, decision ?? '')) return res.status(400).json({ error: 'Décision inconnue' })
  const noteP = typeof note === 'string' ? note.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 500) : null
  try {
    const analyse = await analyseDuCompte(req.params.id, req.userId)
    if (!analyse) return res.status(404).json({ error: 'Analyse introuvable' })
    const r = await query(
      `UPDATE diligences SET decision = $1, decision_le = NOW(), decision_note = $2, updated_at = NOW()
        WHERE analyse_id = $3 AND user_id = $4 RETURNING id`,
      [decision, noteP || null, analyse.id, req.userId]
    )
    if (!r.rows[0]) return res.status(409).json({ error: "Constituez d'abord le dossier avant d'enregistrer la décision" })
    res.json(await dossierComplet(analyse, req.userId))
  } catch (err) {
    console.error('[diligence] décision :', err.message)
    res.status(500).json({ error: 'Erreur serveur' })
  }
})
