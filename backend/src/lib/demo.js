import crypto from 'crypto'
import { pool, query } from '../db.js'
import { remplirExemples } from './exemplesDemo.js'

// Démonstration sans inscription. Chaque visiteur reçoit son propre compte temporaire,
// rempli avec les exemples : le cloisonnement entre comptes suffit alors à garantir
// qu'un texte collé par l'un n'est jamais lu par un autre.
//
// Le compte DEMO_EMAIL (créé par `npm run seed`) n'est plus ouvert aux visiteurs. Il
// porte le compteur journalier commun à tous (cf. reserverAppelDemo).
export const DEMO_EMAIL = (process.env.DEMO_EMAIL || 'demo@regulai.fr').toLowerCase().trim()

// « .invalid » est réservé (RFC 2606) : aucune adresse réelle ne peut s'y trouver.
const DOMAINE_VISITEUR = '@visiteur.invalid'
export const DUREE_VISITEUR_JOURS = 7

// Plafond commun à toute la démonstration, réglable par variable d'environnement.
const DEMO_QUOTA_JOUR = Number(process.env.DEMO_QUOTA_JOUR) || 100
export const MESSAGE_QUOTA_DEMO = 'La démonstration a atteint sa limite du jour. Réessayez demain.'

export const estEmailVisiteur = email => String(email ?? '').toLowerCase().trim().endsWith(DOMAINE_VISITEUR)

export async function estCompteDemo(userId) {
  const r = await query('SELECT email FROM users WHERE id = $1', [userId])
  const email = r.rows[0]?.email
  return email === DEMO_EMAIL || estEmailVisiteur(email)
}

export async function creerVisiteur() {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    // Le mot de passe n'est pas un hachage bcrypt : aucune connexion n'est possible avec.
    const r = await client.query(
      "INSERT INTO users (email, password_hash, plan) VALUES ($1, '!', 'business') RETURNING id",
      [`${crypto.randomUUID()}${DOMAINE_VISITEUR}`]
    )
    const id = r.rows[0].id
    await remplirExemples((sql, params) => client.query(sql, params), id)
    await client.query('COMMIT')
    return id
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {})
    throw err
  } finally {
    client.release()
  }
}

// Efface les comptes de visiteurs expirés, avec tout leur contenu (ON DELETE CASCADE).
export async function purgerVisiteurs() {
  const r = await query(
    `DELETE FROM users WHERE email LIKE '%' || $1 AND created_at < NOW() - ($2 || ' days')::interval`,
    [DOMAINE_VISITEUR, String(DUREE_VISITEUR_JOURS)]
  )
  return r.rowCount
}

// Réserve un appel au modèle, AVANT de le lancer. Une seule requête compte et vérifie :
// des demandes simultanées ne peuvent pas dépasser le plafond. Un appel qui échoue reste
// compté, car il a pu être facturé. Renvoie false quand la limite du jour est atteinte.
export async function reserverAppelDemo() {
  const r = await query(
    `UPDATE users
        SET analyses_count_month = CASE WHEN analyses_reset_at < date_trunc('day', NOW()) THEN 1
                                        ELSE analyses_count_month + 1 END,
            analyses_reset_at = NOW()
      WHERE email = $1
        AND (analyses_reset_at < date_trunc('day', NOW()) OR analyses_count_month < $2)
      RETURNING id`,
    [DEMO_EMAIL, DEMO_QUOTA_JOUR]
  )
  return r.rowCount === 1
}

// Middleware : la démonstration ne crée ni dossier ni campagne.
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
