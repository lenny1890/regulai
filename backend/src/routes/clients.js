import { Router } from 'express'
import { requireAuth } from '../middleware/auth.js'
import { pool, query } from '../db.js'
import { refuserCompteDemo } from '../lib/demo.js'
import { estUuid, nomPropre } from '../lib/validation.js'

// Dossiers clients d'une agence. Toutes les requêtes sont filtrées par user_id :
// un identifiant de dossier deviné ou forgé ne donne jamais accès au dossier
// d'un autre compte (on renvoie 404, sans révéler qu'il existe).
export const clientsRouter = Router()

// Plafond par compte. Le compte de démonstration étant partagé par tous les
// visiteurs, sans plafond n'importe qui pourrait le remplir.
const MAX_DOSSIERS = 50

const demoLectureSeule = refuserCompteDemo(
  'Le compte de démonstration est partagé : ses dossiers ne peuvent pas être créés, renommés ni supprimés.'
)

clientsRouter.get('/clients', requireAuth, async (req, res) => {
  try {
    const r = await query(
      `SELECT c.id, c.nom, c.created_at,
              COUNT(a.id)::int AS nb_analyses,
              MAX(a.created_at) AS derniere_analyse
         FROM clients c
         LEFT JOIN analyses a ON a.client_id = c.id AND a.user_id = c.user_id
        WHERE c.user_id = $1
        GROUP BY c.id
        ORDER BY c.nom`,
      [req.userId]
    )
    res.json(r.rows)
  } catch (err) {
    console.error('[clients] liste :', err.message)
    res.status(500).json({ error: 'Erreur serveur' })
  }
})

clientsRouter.post('/clients', requireAuth, demoLectureSeule, async (req, res) => {
  const nom = nomPropre(req.body?.nom)
  if (!nom) return res.status(400).json({ error: 'Nom de dossier invalide (1 à 80 caractères)' })
  // Compter puis insérer en deux requêtes laissait passer des créations simultanées
  // au-delà du plafond. La ligne du compte est verrouillée le temps de la transaction.
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query('SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [req.userId])
    const n = await client.query('SELECT COUNT(*)::int AS n FROM clients WHERE user_id = $1', [req.userId])
    if (n.rows[0].n >= MAX_DOSSIERS) {
      await client.query('ROLLBACK')
      return res.status(409).json({ error: `Nombre maximal de dossiers atteint (${MAX_DOSSIERS})` })
    }
    const r = await client.query(
      'INSERT INTO clients (user_id, nom) VALUES ($1, $2) RETURNING id, nom, created_at',
      [req.userId, nom]
    )
    await client.query('COMMIT')
    res.status(201).json({ ...r.rows[0], nb_analyses: 0, derniere_analyse: null })
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {})
    console.error('[clients] création :', err.message)
    res.status(500).json({ error: 'Erreur serveur' })
  } finally {
    client.release()
  }
})

clientsRouter.patch('/clients/:id', requireAuth, demoLectureSeule, async (req, res) => {
  if (!estUuid(req.params.id)) return res.status(400).json({ error: 'Identifiant invalide' })
  const nom = nomPropre(req.body?.nom)
  if (!nom) return res.status(400).json({ error: 'Nom de dossier invalide (1 à 80 caractères)' })
  try {
    const r = await query(
      'UPDATE clients SET nom = $1 WHERE id = $2 AND user_id = $3 RETURNING id, nom, created_at',
      [nom, req.params.id, req.userId]
    )
    if (!r.rows[0]) return res.status(404).json({ error: 'Dossier introuvable' })
    res.json(r.rows[0])
  } catch (err) {
    console.error('[clients] renommage :', err.message)
    res.status(500).json({ error: 'Erreur serveur' })
  }
})

clientsRouter.delete('/clients/:id', requireAuth, demoLectureSeule, async (req, res) => {
  if (!estUuid(req.params.id)) return res.status(400).json({ error: 'Identifiant invalide' })
  try {
    // Les analyses du dossier sont conservées et redeviennent « sans dossier »
    // (ON DELETE SET NULL) : une preuve de contrôle ne disparaît pas avec un rangement.
    const r = await query(
      'DELETE FROM clients WHERE id = $1 AND user_id = $2 RETURNING id',
      [req.params.id, req.userId]
    )
    if (!r.rows[0]) return res.status(404).json({ error: 'Dossier introuvable' })
    res.status(204).end()
  } catch (err) {
    console.error('[clients] suppression :', err.message)
    res.status(500).json({ error: 'Erreur serveur' })
  }
})
