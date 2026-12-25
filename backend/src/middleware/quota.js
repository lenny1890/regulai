import { query } from '../db.js'
import { estCompteDemo } from '../lib/demo.js'

// Le compte de démonstration est partagé par tous les visiteurs et n'a pas de quota
// mensuel : sans plafond, n'importe qui pouvait lancer des appels au modèle en boucle,
// aux frais de l'éditeur. Plafond global et journalier, réglable par variable d'env.
const DEMO_QUOTA_JOUR = Number(process.env.DEMO_QUOTA_JOUR) || 100

const PLAN_LIMITS = { free: 5, starter: 30, business: Infinity, agency: Infinity }

export async function checkQuota(req, res, next) {
  // Bug 2 : les requêtes SQL n'étaient pas protégées — une promesse rejetée
  // remontait non capturée au lieu de produire une réponse HTTP propre.
  try {
    const result = await query(
      'SELECT plan, analyses_count_month, analyses_reset_at FROM users WHERE id = $1',
      [req.userId]
    )
    const user = result.rows[0]
    if (!user) return res.status(404).json({ error: 'Utilisateur introuvable' })

    // Reset mensuel paresseux : si le mois a changé depuis le dernier reset, on remet à zéro
    const resetAt = new Date(user.analyses_reset_at)
    const now = new Date()
    const monthChanged =
      resetAt.getFullYear() !== now.getFullYear() || resetAt.getMonth() !== now.getMonth()

    if (monthChanged) {
      await query(
        'UPDATE users SET analyses_count_month = 0, analyses_reset_at = NOW() WHERE id = $1',
        [req.userId]
      )
      user.analyses_count_month = 0
    }

    const limit = PLAN_LIMITS[user.plan] ?? 5
    if (user.analyses_count_month >= limit) {
      return res.status(402).json({
        error: 'Quota mensuel atteint',
        plan: user.plan,
        limit,
      })
    }
    if (await estCompteDemo(req.userId)) {
    const j = await query(
      "SELECT COUNT(*)::int AS n FROM analyses WHERE user_id = $1 AND created_at >= date_trunc('day', NOW())",
      [req.userId]
    )
    if (j.rows[0].n >= DEMO_QUOTA_JOUR) {
      return res.status(429).json({ error: 'La démonstration a atteint sa limite du jour. Réessayez demain.' })
    }
  }
  req.userPlan = user.plan
    next()
  } catch (err) {
    console.error('Erreur checkQuota:', err.message)
    res.status(500).json({ error: 'Erreur serveur' })
  }
}
