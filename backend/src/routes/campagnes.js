import { Router } from 'express'
import { requireAuth } from '../middleware/auth.js'
import { pool, query } from '../db.js'
import { refuserCompteDemo } from '../lib/demo.js'
import { estUuid, nomPropre } from '../lib/validation.js'
import { SQL_VERDICT, formaterAnalyse, JOINTURE_VERSION_RETENUE, COLONNES_VERSION_RETENUE } from '../services/resultat.js'

// Campagnes d'une agence : plusieurs messages (email, SMS, bannière, landing,
// post) contrôlés ensemble pour un même client, d'où UN rapport daté. Toutes les
// requêtes sont filtrées par user_id : un identifiant de campagne deviné ou forgé
// ne donne jamais accès à la campagne d'un autre compte (404, sans révéler
// qu'elle existe).
export const campagnesRouter = Router()

// Plafond par compte. Le compte de démonstration étant partagé par tous les
// visiteurs, sans plafond n'importe qui pourrait le remplir.
const MAX_CAMPAGNES = 200
const NOM_MAX = 120

const demoLectureSeule = refuserCompteDemo(
  'Le compte de démonstration est partagé : ses campagnes ne peuvent pas être créées, renommées ni supprimées.'
)

const NOM_INVALIDE = `Nom de campagne invalide (1 à ${NOM_MAX} caractères)`

function identifiantValide(req, res) {
  if (!estUuid(req.params.id)) {
    res.status(400).json({ error: 'Identifiant invalide' })
    return false
  }
  return true
}

campagnesRouter.get('/campagnes', requireAuth, async (req, res) => {
  const { client_id } = req.query
  if (client_id != null && client_id !== 'aucun' && !estUuid(client_id)) {
    return res.status(400).json({ error: 'Dossier client invalide' })
  }
  try {
    const params = [req.userId]
    let filtre = ''
    if (client_id === 'aucun') filtre = 'AND c.client_id IS NULL'
    else if (client_id) { params.push(client_id); filtre = 'AND c.client_id = $2' }
    const r = await query(
      `SELECT c.id, c.nom, c.client_id, cl.nom AS client_nom, c.created_at,
              COUNT(a.id)::int AS nb_messages,
              MIN(a.score)::int AS pire_score,
              -- Verdict du message le plus exposé : revoir, puis corriger, puis rien.
              (ARRAY_AGG(${SQL_VERDICT} ORDER BY CASE ${SQL_VERDICT} WHEN 'revoir' THEN 0 WHEN 'corriger' THEN 1 ELSE 2 END)
                 FILTER (WHERE a.id IS NOT NULL))[1] AS pire_verdict,
              COALESCE(SUM(
                CASE WHEN jsonb_typeof(a.risks_json) = 'array'
                     THEN (SELECT COUNT(*) FROM jsonb_array_elements(a.risks_json) r WHERE r->>'severity' = 'high')
                     ELSE 0 END
              ), 0)::int AS nb_risques_eleves
         FROM campagnes c
         LEFT JOIN clients cl ON cl.id = c.client_id AND cl.user_id = c.user_id
         LEFT JOIN analyses a ON a.campagne_id = c.id AND a.user_id = c.user_id
        WHERE c.user_id = $1 ${filtre}
        GROUP BY c.id, cl.nom
        ORDER BY c.created_at DESC`,
      params
    )
    res.json(r.rows)
  } catch (err) {
    console.error('[campagnes] liste :', err.message)
    res.status(500).json({ error: 'Erreur serveur' })
  }
})

campagnesRouter.post('/campagnes', requireAuth, demoLectureSeule, async (req, res) => {
  const nom = nomPropre(req.body?.nom, NOM_MAX)
  if (!nom) return res.status(400).json({ error: NOM_INVALIDE })
  const clientId = req.body?.client_id ?? null
  if (clientId != null && !estUuid(clientId)) {
    return res.status(400).json({ error: 'Dossier client invalide' })
  }
  // Compter puis insérer en deux requêtes laissait passer des créations simultanées
  // au-delà du plafond. La ligne du compte est verrouillée le temps de la transaction.
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query('SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [req.userId])
    let clientNom = null
    if (clientId != null) {
      const d = await client.query('SELECT nom FROM clients WHERE id = $1 AND user_id = $2', [clientId, req.userId])
      if (!d.rows[0]) {
        await client.query('ROLLBACK')
        return res.status(404).json({ error: 'Dossier client introuvable' })
      }
      clientNom = d.rows[0].nom
    }
    const n = await client.query('SELECT COUNT(*)::int AS n FROM campagnes WHERE user_id = $1', [req.userId])
    if (n.rows[0].n >= MAX_CAMPAGNES) {
      await client.query('ROLLBACK')
      return res.status(409).json({ error: `Nombre maximal de campagnes atteint (${MAX_CAMPAGNES})` })
    }
    const r = await client.query(
      `INSERT INTO campagnes (user_id, nom, client_id)
       VALUES ($1, $2, (SELECT id FROM clients WHERE id = $3 AND user_id = $1))
       RETURNING id, nom, client_id, created_at`,
      [req.userId, nom, clientId]
    )
    await client.query('COMMIT')
    res.status(201).json({
      ...r.rows[0],
      client_nom: r.rows[0].client_id ? clientNom : null,
      nb_messages: 0, pire_score: null, pire_verdict: null, nb_risques_eleves: 0,
    })
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {})
    console.error('[campagnes] création :', err.message)
    res.status(500).json({ error: 'Erreur serveur' })
  } finally {
    client.release()
  }
})

campagnesRouter.get('/campagnes/:id', requireAuth, async (req, res) => {
  if (!identifiantValide(req, res)) return
  try {
    const c = await query(
      `SELECT c.id, c.nom, c.client_id, cl.nom AS client_nom, c.created_at
         FROM campagnes c
         LEFT JOIN clients cl ON cl.id = c.client_id AND cl.user_id = c.user_id
        WHERE c.id = $1 AND c.user_id = $2`,
      [req.params.id, req.userId]
    )
    if (!c.rows[0]) return res.status(404).json({ error: 'Campagne introuvable' })
    // Mêmes colonnes que GET /analyses/:id : le rapport de campagne se construit
    // sans requête supplémentaire par message.
    const a = await query(
      `SELECT a.*, cl.nom AS client_nom, ${COLONNES_VERSION_RETENUE}
         FROM analyses a
         LEFT JOIN clients cl ON cl.id = a.client_id AND cl.user_id = a.user_id
         ${JOINTURE_VERSION_RETENUE}
        WHERE a.campagne_id = $1 AND a.user_id = $2
        ORDER BY a.created_at
        LIMIT 200`,
      [req.params.id, req.userId]
    )
    res.json({ ...c.rows[0], analyses: a.rows.map(formaterAnalyse) })
  } catch (err) {
    console.error('[campagnes] lecture :', err.message)
    res.status(500).json({ error: 'Erreur serveur' })
  }
})

campagnesRouter.patch('/campagnes/:id', requireAuth, demoLectureSeule, async (req, res) => {
  if (!identifiantValide(req, res)) return
  const nom = nomPropre(req.body?.nom, NOM_MAX)
  if (!nom) return res.status(400).json({ error: NOM_INVALIDE })
  try {
    const r = await query(
      'UPDATE campagnes SET nom = $1 WHERE id = $2 AND user_id = $3 RETURNING id, nom, client_id, created_at',
      [nom, req.params.id, req.userId]
    )
    if (!r.rows[0]) return res.status(404).json({ error: 'Campagne introuvable' })
    res.json(r.rows[0])
  } catch (err) {
    console.error('[campagnes] renommage :', err.message)
    res.status(500).json({ error: 'Erreur serveur' })
  }
})

campagnesRouter.delete('/campagnes/:id', requireAuth, demoLectureSeule, async (req, res) => {
  if (!identifiantValide(req, res)) return
  try {
    // Les analyses de la campagne sont conservées (ON DELETE SET NULL).
    const r = await query(
      'DELETE FROM campagnes WHERE id = $1 AND user_id = $2 RETURNING id',
      [req.params.id, req.userId]
    )
    if (!r.rows[0]) return res.status(404).json({ error: 'Campagne introuvable' })
    res.status(204).end()
  } catch (err) {
    console.error('[campagnes] suppression :', err.message)
    res.status(500).json({ error: 'Erreur serveur' })
  }
})
