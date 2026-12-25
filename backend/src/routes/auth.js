import { Router } from 'express'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import crypto from 'crypto'
import { query } from '../db.js'
import { DEMO_EMAIL, creerVisiteur, estEmailVisiteur } from '../lib/demo.js'

export const authRouter = Router()

const ACCESS_EXPIRY = '1h'
const REFRESH_EXPIRY_MS = 30 * 24 * 60 * 60 * 1000

function signAccess(userId) {
  return jwt.sign({ sub: userId }, process.env.JWT_SECRET, { expiresIn: ACCESS_EXPIRY })
}

async function createRefreshToken(userId, res) {
  const token = crypto.randomBytes(40).toString('hex')
  const hash = crypto.createHash('sha256').update(token).digest('hex')
  const expiresAt = new Date(Date.now() + REFRESH_EXPIRY_MS)
  await query(
    'INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, $3)',
    [userId, hash, expiresAt]
  )
  res.cookie('refreshToken', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: REFRESH_EXPIRY_MS,
  })
  return token
}

authRouter.post('/register', async (req, res) => {
  const { email, password } = req.body
  if (!email || !password || password.length < 8) {
    return res.status(400).json({ error: 'Email et mot de passe requis (8 chars min)' })
  }
  if (estEmailVisiteur(email)) return res.status(400).json({ error: 'Adresse email invalide' })
  try {
    const hash = await bcrypt.hash(password, 12)
    const result = await query(
      'INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id',
      [email.toLowerCase().trim(), hash]
    )
    const userId = result.rows[0].id
    const accessToken = signAccess(userId)
    await createRefreshToken(userId, res)
    res.status(201).json({ accessToken })
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Email déjà utilisé' })
    res.status(500).json({ error: 'Erreur serveur' })
  }
})

const DUMMY_HASH = '$2a$12$invalide.hash.pour.timing.attack.protection000000000000'

authRouter.post('/login', async (req, res) => {
  const { email, password } = req.body
  if (!email || !password) {
    return res.status(400).json({ error: 'Email et mot de passe requis' })
  }
  try {
    const result = await query('SELECT id, password_hash FROM users WHERE email = $1', [email.toLowerCase().trim()])
    const user = result.rows[0]
    const hashToCompare = user ? user.password_hash : DUMMY_HASH
    const match = await bcrypt.compare(password, hashToCompare)
    if (!user || !match) {
      return res.status(401).json({ error: 'Identifiants incorrects' })
    }
    const accessToken = signAccess(user.id)
    await createRefreshToken(user.id, res)
    res.json({ accessToken })
  } catch {
    res.status(500).json({ error: 'Erreur serveur' })
  }
})

// Session d'essai sans inscription : on clique sur « Essayer », on analyse. Chaque
// appel crée un compte temporaire propre au visiteur (cf. lib/demo.js).
//
// À désactiver en posant DEMO_MODE=false le jour où l'on remet une vraie inscription.
const DEMO_MODE = process.env.DEMO_MODE !== 'false'

authRouter.post('/demo', async (req, res) => {
  if (!DEMO_MODE) {
    return res.status(404).json({ error: 'Mode démo désactivé' })
  }
  try {
    // Sans le compte du seed, le plafond du jour ne peut pas être compté : on refuse.
    const modele = await query('SELECT 1 FROM users WHERE email = $1', [DEMO_EMAIL])
    if (!modele.rows[0]) {
      return res.status(503).json({ error: "Compte de démonstration indisponible" })
    }
    const userId = await creerVisiteur()
    const accessToken = signAccess(userId)
    await createRefreshToken(userId, res)
    res.json({ accessToken, demo: true })
  } catch (err) {
    console.error('[demo] ouverture de session :', err.message)
    res.status(500).json({ error: 'Erreur serveur' })
  }
})

authRouter.post('/refresh', async (req, res) => {
  const token = req.cookies?.refreshToken
  if (!token) return res.status(401).json({ error: 'Refresh token manquant' })
  try {
    const hash = crypto.createHash('sha256').update(token).digest('hex')
    const result = await query(
      // Les sessions ouvertes sur l'ancien compte partagé ne sont plus renouvelées :
      // elles donnaient accès aux textes de tous les visiteurs.
      `SELECT r.id, r.user_id FROM refresh_tokens r JOIN users u ON u.id = r.user_id
        WHERE r.token_hash = $1 AND r.revoked = false AND r.expires_at > NOW() AND u.email <> $2`,
      [hash, DEMO_EMAIL]
    )
    if (!result.rows[0]) return res.status(401).json({ error: 'Token invalide ou expiré' })
    const { id, user_id } = result.rows[0]
    // Rotation : invalide l'ancien token avant d'en émettre un nouveau
    await query('UPDATE refresh_tokens SET revoked = true WHERE id = $1', [id])
    const accessToken = signAccess(user_id)
    await createRefreshToken(user_id, res)
    res.json({ accessToken })
  } catch {
    res.status(500).json({ error: 'Erreur serveur' })
  }
})
