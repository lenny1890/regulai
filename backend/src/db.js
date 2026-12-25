import pg from 'pg'
import dotenv from 'dotenv'
dotenv.config()

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL environment variable is not set')
}

const { Pool } = pg

const connectionString = process.env.DATABASE_URL

// Neon exige TLS. On n'active pas le SSL :
//  - si l'URL porte déjà un paramètre sslmode (pg le gère alors lui-même) ;
//  - en local, où le Postgres de dev n'a pas de certificat.
const hasSslMode = /[?&]sslmode=/.test(connectionString)
const isLocal = /@(localhost|127\.0\.0\.1|\[::1\])([:/]|$)/.test(connectionString)
const needsSsl = !hasSslMode && !isLocal

export const pool = new Pool({
  connectionString,
  // Avec Fluid compute, une même instance sert plusieurs requêtes à la fois : une
  // seule connexion faisait expirer les requêtes concurrentes. Le pooling réel reste assuré par pgbouncer côté Neon (chaîne POOLÉE).
  max: 4,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
  ...(needsSsl ? { ssl: { rejectUnauthorized: false } } : {}),
})

export async function query(text, params) {
  const client = await pool.connect()
  try {
    return await client.query(text, params)
  } finally {
    client.release()
  }
}
