import { Router } from 'express'
import { requireAuth } from '../middleware/auth.js'
import { query } from '../db.js'
import { nomPropre } from '../lib/validation.js'
import { estCompteDemo } from '../lib/demo.js'

// Identité de l'agence, reprise en tête de chaque rapport.
export const agenceRouter = Router()

const LOGO_MAX_OCTETS = 150 * 1024
const LOGO_MAX_PX = 2000

// Seuls PNG et JPEG sont acceptés, et le type est vérifié sur les octets du
// fichier, pas seulement sur l'en-tête déclaré. Le SVG est exclu : c'est du XML
// qui peut embarquer du script, et le logo est réaffiché à des tiers (clients,
// annonceurs) dans le rapport.
const SIGNATURES = {
  png: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  jpeg: [0xff, 0xd8, 0xff],
}

export function validerLogo(dataUrl) {
  if (typeof dataUrl !== 'string') return { erreur: 'Logo invalide' }
  const m = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl)
  if (!m) return { erreur: 'Le logo doit être une image PNG ou JPEG' }
  const octets = Buffer.from(m[2], 'base64')
  if (octets.length === 0) return { erreur: 'Logo vide' }
  if (octets.length > LOGO_MAX_OCTETS) return { erreur: 'Logo trop lourd (150 Ko maximum)' }
  const attendue = SIGNATURES[m[1]]
  if (!attendue.every((o, i) => octets[i] === o)) {
    return { erreur: "Le contenu du fichier ne correspond pas à une image " + m[1].toUpperCase() }
  }
  const dim = dimensionsImage(m[1], octets)
  if (!dim) return { erreur: "Les dimensions de l'image sont illisibles" }
  if (dim.l < 1 || dim.h < 1 || dim.l > LOGO_MAX_PX || dim.h > LOGO_MAX_PX) {
    return { erreur: `Logo trop grand (${LOGO_MAX_PX} × ${LOGO_MAX_PX} pixels maximum)` }
  }
  return { ok: true }
}

// Un PNG de 150 Ko peut déclarer 50 000 × 50 000 pixels : décompressé dans le
// navigateur ou le générateur de PDF, il bloquerait l'onglet de l'agence.
function dimensionsImage(type, o) {
  if (type === 'png') {
    // En-tête IHDR : largeur et hauteur aux octets 16 et 20.
    if (o.length < 24) return null
    return { l: o.readUInt32BE(16), h: o.readUInt32BE(20) }
  }
  // JPEG : parcourir les segments jusqu'au marqueur SOF (C0 à CF, sauf C4, C8, CC).
  let i = 2
  while (i + 9 < o.length) {
    if (o[i] !== 0xff) return null
    const marqueur = o[i + 1]
    if (marqueur >= 0xc0 && marqueur <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marqueur)) {
      return { h: o.readUInt16BE(i + 5), l: o.readUInt16BE(i + 7) }
    }
    i += 2 + o.readUInt16BE(i + 2)
  }
  return null
}

agenceRouter.get('/agence', requireAuth, async (req, res) => {
  try {
    const r = await query('SELECT agence_nom, agence_logo FROM users WHERE id = $1', [req.userId])
    const u = r.rows[0]
    if (!u) return res.status(404).json({ error: 'Compte introuvable' })
    res.json({ nom: u.agence_nom ?? null, logo: u.agence_logo ?? null, demo: await estCompteDemo(req.userId) })
  } catch (err) {
    console.error('[agence] lecture :', err.message)
    res.status(500).json({ error: 'Erreur serveur' })
  }
})

agenceRouter.put('/agence', requireAuth, async (req, res) => {
  try {
    if (await estCompteDemo(req.userId)) {
      return res.status(403).json({
        error: "Le compte de démonstration est partagé : son nom et son logo ne peuvent pas être modifiés.",
      })
    }
    const champs = []
    const valeurs = []
    if ('nom' in (req.body ?? {})) {
      if (req.body.nom === null || req.body.nom === '') {
        champs.push('agence_nom = NULL')
      } else {
        const nom = nomPropre(req.body.nom)
        if (!nom) return res.status(400).json({ error: "Nom d'agence invalide (1 à 80 caractères)" })
        valeurs.push(nom); champs.push(`agence_nom = $${valeurs.length}`)
      }
    }
    if ('logo' in (req.body ?? {})) {
      if (req.body.logo === null) {
        champs.push('agence_logo = NULL')
      } else {
        const v = validerLogo(req.body.logo)
        if (v.erreur) return res.status(400).json({ error: v.erreur })
        valeurs.push(req.body.logo); champs.push(`agence_logo = $${valeurs.length}`)
      }
    }
    if (champs.length === 0) return res.status(400).json({ error: 'Rien à modifier' })
    valeurs.push(req.userId)
    const r = await query(
      `UPDATE users SET ${champs.join(', ')} WHERE id = $${valeurs.length} RETURNING agence_nom, agence_logo`,
      valeurs
    )
    res.json({ nom: r.rows[0].agence_nom ?? null, logo: r.rows[0].agence_logo ?? null, demo: false })
  } catch (err) {
    console.error('[agence] mise à jour :', err.message)
    res.status(500).json({ error: 'Erreur serveur' })
  }
})
