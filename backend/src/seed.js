// Seed du compte de démo : crée l'utilisateur et 3 analyses d'exemple réalistes
// pour que le Dashboard et l'historique ne soient pas vides pendant la démo.
// Idempotent : ré-exécutable sans créer de doublon.
//
// Usage : DEMO_PASSWORD='...' npm run seed
import bcrypt from 'bcryptjs'
import { pool } from './db.js'
import { DEMO_EMAIL } from './lib/demo.js'
import { remplirExemples } from './lib/exemplesDemo.js'

const DEMO_PASSWORD = process.env.DEMO_PASSWORD
const DEMO_PLAN = 'business'  // sans quota mensuel : la démo a son propre plafond journalier

async function seed() {
  if (!DEMO_PASSWORD) {
    throw new Error(
      "DEMO_PASSWORD n'est pas définie — refus de créer le compte de démo avec un mot de passe par défaut."
    )
  }
  if (DEMO_PASSWORD.length < 8) {
    throw new Error('DEMO_PASSWORD doit faire au moins 8 caractères.')
  }

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12)

  // Idempotent : ré-exécuter met simplement le mot de passe et le plan à jour.
  const userResult = await pool.query(
    `INSERT INTO users (email, password_hash, plan)
     VALUES ($1, $2, $3)
     ON CONFLICT (email)
     DO UPDATE SET password_hash = EXCLUDED.password_hash, plan = EXCLUDED.plan
     RETURNING id`,
    [DEMO_EMAIL, passwordHash, DEMO_PLAN]
  )
  const userId = userResult.rows[0].id
  console.log(`[seed] compte de démo prêt : ${DEMO_EMAIL}`)

  const inserted = await remplirExemples((sql, params) => pool.query(sql, params), userId)

  console.log(`[seed] done — ${inserted} analyse(s) insérée(s)`)
}

seed()
  .catch(err => {
    console.error('[seed] error:', err.message)
    process.exitCode = 1
  })
  .finally(() => pool.end())
