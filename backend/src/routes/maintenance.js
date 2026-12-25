import { Router } from 'express'
import { timingSafeEqual } from 'crypto'
import { query } from '../db.js'
import { purgerVisiteurs } from '../lib/demo.js'

// Tâches de maintenance appelées par la planification de Vercel (vercel.json, « crons »).
// Vercel envoie « Authorization: Bearer <CRON_SECRET> » quand la variable CRON_SECRET
// est définie dans le projet. Sans elle, la route reste fermée.
export const maintenanceRouter = Router()

function autorise(req) {
  const secret = process.env.CRON_SECRET
  if (!secret) return false
  const recu = Buffer.from(req.get('authorization') ?? '')
  const attendu = Buffer.from(`Bearer ${secret}`)
  // Comparaison à temps constant : la longueur seule ne doit rien révéler du secret.
  return recu.length === attendu.length && timingSafeEqual(recu, attendu)
}

// Durée de conservation annoncée dans la politique de confidentialité : une analyse
// (texte collé, résultat, dossier de diligence rattaché) est effacée 12 mois après sa
// création. La date est posée par la migration 004 (colonne purge_at) ; jusqu'au
// 18/11/2026, rien ne l'appliquait.
maintenanceRouter.get('/maintenance/purge', async (req, res) => {
  if (!process.env.CRON_SECRET) return res.status(503).json({ error: 'Purge désactivée : CRON_SECRET absent' })
  if (!autorise(req)) return res.status(401).json({ error: 'Non autorisé' })
  try {
    const r = await query('DELETE FROM analyses WHERE purge_at IS NOT NULL AND purge_at < NOW()')
    const visiteurs = await purgerVisiteurs()
    console.info(`[maintenance] purge : ${r.rowCount} analyse(s) et ${visiteurs} visiteur(s) effacés`)
    res.json({ effacees: r.rowCount, visiteurs })
  } catch (err) {
    console.error('[maintenance] purge :', err.message)
    res.status(500).json({ error: 'Erreur serveur' })
  }
})
