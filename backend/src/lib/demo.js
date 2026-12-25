import { query } from '../db.js'

// Le compte de démonstration est partagé par tous les visiteurs du site
// (cf. POST /api/auth/demo). Tout ce qu'un visiteur y modifie, les autres le
// voient. Les routes qui changent l'identité affichée à tous (nom d'agence,
// logo) doivent donc refuser ce compte.
const DEMO_EMAIL = (process.env.DEMO_EMAIL || 'demo@regulai.fr').toLowerCase().trim()

export async function estCompteDemo(userId) {
  const r = await query('SELECT email FROM users WHERE id = $1', [userId])
  return r.rows[0]?.email === DEMO_EMAIL
}

// Middleware : refuse les écritures visibles par tous depuis le compte partagé.
// Un nom de dossier ou une note saisis par un visiteur finiraient sinon dans les
// écrans et les rapports PDF des visiteurs suivants.
export function refuserCompteDemo(message) {
  return async (req, res, next) => {
    try {
      if (await estCompteDemo(req.userId)) return res.status(403).json({ error: message })
      next()
    } catch (err) {
      console.error('[demo] vérification :', err.message)
      res.status(500).json({ error: 'Erreur serveur' })
    }
  }
}
