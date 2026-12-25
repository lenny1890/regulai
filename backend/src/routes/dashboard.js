import { Router } from 'express'
import { requireAuth } from '../middleware/auth.js'
import { query } from '../db.js'
import { SQL_VERDICT, verdictDe } from '../services/resultat.js'

export const dashboardRouter = Router()

dashboardRouter.get('/dashboard', requireAuth, async (req, res) => {
  try {
    const [kpis, history, topIssues, scoreEvolution] = await Promise.all([
      query(
        `SELECT
          COUNT(*)::int AS total_analyses,
          ROUND(AVG(score))::int AS avg_score,
          -- Seuils alignés sur les bandes de score.js (85 / 70 / 40). Ils étaient
          -- restés à 80 et 50, si bien que le tableau de bord et la page d'analyse
          -- pouvaient rendre deux verdicts différents pour la même analyse.
          COUNT(*) FILTER (WHERE score >= 85)::int AS publiable_count,
          COUNT(*) FILTER (WHERE score < 40)::int AS ne_pas_publier_count,
          COUNT(*) FILTER (WHERE is_approved = true)::int AS approved_count,
          -- Le score n'est plus affiché : l'écran montre le nombre d'analyses par verdict.
          COUNT(*) FILTER (WHERE ${SQL_VERDICT} = 'revoir')::int AS revoir_count,
          COUNT(*) FILTER (WHERE ${SQL_VERDICT} = 'corriger')::int AS corriger_count,
          COUNT(*) FILTER (WHERE ${SQL_VERDICT} = 'rien')::int AS rien_count
         FROM analyses a
         WHERE user_id = $1 AND created_at > NOW() - INTERVAL '30 days'`,
        [req.userId]
      ),
      query(
        `SELECT id, channel, score, headline, risks_json, is_approved, created_at, verdict, corrected_version_possible
         FROM analyses WHERE user_id = $1
         ORDER BY created_at DESC LIMIT 20`,
        [req.userId]
      ),
      // Top problèmes récurrents
      query(
        `SELECT risks_json FROM analyses WHERE user_id = $1
         ORDER BY created_at DESC LIMIT 30`,
        [req.userId]
      ),
      // Évolution score sur 30j
      query(
        `SELECT
          DATE_TRUNC('day', created_at)::date AS day,
          ROUND(AVG(score))::int AS avg_score,
          COUNT(*)::int AS count
         FROM analyses WHERE user_id = $1
           AND created_at > NOW() - INTERVAL '30 days'
         GROUP BY DATE_TRUNC('day', created_at)
         ORDER BY day ASC`,
        [req.userId]
      ),
    ])

    const { total_analyses, avg_score, publiable_count, ne_pas_publier_count, approved_count, revoir_count, corriger_count, rien_count } = kpis.rows[0]

    // Agrégation top issues
    const issueMap = {}
    for (const row of topIssues.rows) {
      const risks = Array.isArray(row.risks_json) ? row.risks_json : []
      for (const r of risks) {
        const key = `${r.domain}::${r.title || r.description || ''}`
        if (!issueMap[key]) issueMap[key] = { domain: r.domain, title: r.title || r.description || '', count: 0 }
        issueMap[key].count++
      }
    }
    const topIssuesList = Object.values(issueMap)
      .sort((a, b) => b.count - a.count)
      .slice(0, 3)

    res.json({
      kpis: {
        total_analyses,
        avg_score: avg_score ?? 0,
        publiable_count,
        ne_pas_publier_count,
        approved_count,
        publiable_rate: total_analyses > 0 ? Math.round((publiable_count / total_analyses) * 100) : 0,
        revoir_count,
        corriger_count,
        rien_count,
      },
      history: history.rows.map(l => ({ ...l, verdict: verdictDe(l) })),
      top_issues: topIssuesList,
      score_evolution: scoreEvolution.rows,
    })
  } catch (err) {
    console.error('[dashboard] :', err.message)
    res.status(500).json({ error: 'Erreur serveur' })
  }
})
