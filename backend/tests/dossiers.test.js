// Dossiers clients et identité de l'agence (idée C).
// Ce qui compte ici n'est pas le chemin heureux, mais les cloisons : un compte
// ne doit jamais lire, modifier, supprimer ni utiliser le dossier d'un autre,
// et le logo ne doit accepter que de vraies images PNG ou JPEG.
import request from 'supertest'
import { app } from '../src/server.js'
import { query } from '../src/db.js'

const A = 'test_dossiers_a@regulai.test'
const B = 'test_dossiers_b@regulai.test'
let tokenA, tokenB, dossierDeB

// PNG 1×1 réel : sa signature commence par 89 50 4E 47.
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='

async function nouveauCompte(email) {
  await query('DELETE FROM users WHERE email = $1', [email])
  const r = await request(app).post('/api/auth/register').send({ email, password: 'password123' })
  return r.body.accessToken
}

beforeAll(async () => {
  tokenA = await nouveauCompte(A)
  tokenB = await nouveauCompte(B)
  const r = await request(app).post('/api/clients')
    .set('Authorization', `Bearer ${tokenB}`).send({ nom: 'Client secret de B' })
  dossierDeB = r.body.id
})

afterAll(async () => {
  // Les dossiers et jetons partent en cascade avec les comptes.
  await query('DELETE FROM users WHERE email = ANY($1)', [[A, B]])
  // pool.end() est géré par setup.test.js, dernier fichier exécuté.
})

describe('dossiers clients', () => {
  it('crée, liste, renomme et supprime un dossier', async () => {
    const c = await request(app).post('/api/clients')
      .set('Authorization', `Bearer ${tokenA}`).send({ nom: '  Boutique Lumière  ' })
    expect(c.status).toBe(201)
    expect(c.body.nom).toBe('Boutique Lumière')

    const l = await request(app).get('/api/clients').set('Authorization', `Bearer ${tokenA}`)
    expect(l.body.map(d => d.nom)).toContain('Boutique Lumière')

    const p = await request(app).patch(`/api/clients/${c.body.id}`)
      .set('Authorization', `Bearer ${tokenA}`).send({ nom: 'Boutique Lumière Lyon' })
    expect(p.body.nom).toBe('Boutique Lumière Lyon')

    const d = await request(app).delete(`/api/clients/${c.body.id}`).set('Authorization', `Bearer ${tokenA}`)
    expect(d.status).toBe(204)
  })

  it('refuse un nom vide, trop long ou absent', async () => {
    for (const nom of ['', '   ', 'x'.repeat(81), undefined, 42]) {
      const r = await request(app).post('/api/clients').set('Authorization', `Bearer ${tokenA}`).send({ nom })
      expect(r.status).toBe(400)
    }
  })

  it("ne laisse jamais voir le dossier d'un autre compte", async () => {
    const l = await request(app).get('/api/clients').set('Authorization', `Bearer ${tokenA}`)
    expect(l.body.map(d => d.id)).not.toContain(dossierDeB)
  })

  it("ne laisse ni renommer ni supprimer le dossier d'un autre compte", async () => {
    const p = await request(app).patch(`/api/clients/${dossierDeB}`)
      .set('Authorization', `Bearer ${tokenA}`).send({ nom: 'piraté' })
    expect(p.status).toBe(404)
    const d = await request(app).delete(`/api/clients/${dossierDeB}`).set('Authorization', `Bearer ${tokenA}`)
    expect(d.status).toBe(404)
    const encore = await query('SELECT nom FROM clients WHERE id = $1', [dossierDeB])
    expect(encore.rows[0].nom).toBe('Client secret de B')
  })

  it("refuse d'analyser dans le dossier d'un autre compte, avant tout appel au modèle", async () => {
    const r = await request(app).post('/api/analyse').set('Authorization', `Bearer ${tokenA}`)
      .send({ text: 'Profitez de -50 % ce week-end sur tout le site.', channel: 'email', client_id: dossierDeB })
    expect(r.status).toBe(404)
  })

  it('rejette un identifiant de dossier mal formé avec un 400, pas un 500', async () => {
    const r = await request(app).post('/api/analyse').set('Authorization', `Bearer ${tokenA}`)
      .send({ text: 'Profitez de -50 % ce week-end sur tout le site.', channel: 'email', client_id: "1' OR '1'='1" })
    expect(r.status).toBe(400)
    const l = await request(app).get('/api/analyses?client_id=pas-un-uuid').set('Authorization', `Bearer ${tokenA}`)
    expect(l.status).toBe(400)
    const p = await request(app).patch('/api/clients/pas-un-uuid').set('Authorization', `Bearer ${tokenA}`).send({ nom: 'x' })
    expect(p.status).toBe(400)
  })

  it('accepte le nouveau canal « formulaire »', async () => {
    // Texte trop court : la validation répond avant tout appel au modèle, mais le
    // canal, lui, doit avoir été accepté (sinon l'erreur serait « Type de contenu invalide »).
    const r = await request(app).post('/api/analyse').set('Authorization', `Bearer ${tokenA}`)
      .send({ text: 'court', channel: 'formulaire' })
    expect(r.status).toBe(400)
    expect(r.body.error).not.toBe('Type de contenu invalide')
  })
})

describe("identité de l'agence", () => {
  it('enregistre un nom et un logo PNG valides', async () => {
    const r = await request(app).put('/api/agence').set('Authorization', `Bearer ${tokenA}`)
      .send({ nom: 'Agence Test', logo: PNG })
    expect(r.status).toBe(200)
    expect(r.body.nom).toBe('Agence Test')
    expect(r.body.logo).toBe(PNG)
  })

  it('refuse un SVG, même déclaré comme image', async () => {
    const svg = 'data:image/svg+xml;base64,' + Buffer.from('<svg onload="alert(1)"/>').toString('base64')
    const r = await request(app).put('/api/agence').set('Authorization', `Bearer ${tokenA}`).send({ logo: svg })
    expect(r.status).toBe(400)
  })

  it("refuse un fichier qui se dit PNG mais n'en est pas un", async () => {
    const faux = 'data:image/png;base64,' + Buffer.from('<script>alert(1)</script>').toString('base64')
    const r = await request(app).put('/api/agence').set('Authorization', `Bearer ${tokenA}`).send({ logo: faux })
    expect(r.status).toBe(400)
  })

  it('refuse un logo de plus de 150 Ko', async () => {
    const gros = Buffer.alloc(160 * 1024)
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(gros)
    const r = await request(app).put('/api/agence').set('Authorization', `Bearer ${tokenA}`)
      .send({ logo: 'data:image/png;base64,' + gros.toString('base64') })
    expect(r.status).toBe(400)
  })

  it('verrouille le nom et le logo du compte de démonstration partagé', async () => {
    const demo = await request(app).post('/api/auth/demo')
    if (demo.status !== 200) return  // pas de compte de démo dans cette base : rien à vérifier
    const r = await request(app).put('/api/agence')
      .set('Authorization', `Bearer ${demo.body.accessToken}`).send({ nom: 'Défacement' })
    expect(r.status).toBe(403)
  })

  it('verrouille la création, le renommage et la suppression des dossiers de la démonstration', async () => {
    const demo = await request(app).post('/api/auth/demo')
    if (demo.status !== 200) return
    const t = demo.body.accessToken
    const liste = await request(app).get('/api/clients').set('Authorization', `Bearer ${t}`)
    expect(liste.status).toBe(200)
    expect((await request(app).post('/api/clients').set('Authorization', `Bearer ${t}`).send({ nom: 'Défacement' })).status).toBe(403)
    const un = liste.body[0]
    if (un) {
      expect((await request(app).patch(`/api/clients/${un.id}`).set('Authorization', `Bearer ${t}`).send({ nom: 'Défacement' })).status).toBe(403)
      expect((await request(app).delete(`/api/clients/${un.id}`).set('Authorization', `Bearer ${t}`)).status).toBe(403)
    }
  })

  it('refuse un PNG qui déclare des dimensions démesurées', async () => {
    const octets = Buffer.from(PNG.split(',')[1], 'base64')
    octets.writeUInt32BE(50000, 16)
    octets.writeUInt32BE(50000, 20)
    const r = await request(app).put('/api/agence').set('Authorization', `Bearer ${tokenA}`)
      .send({ logo: 'data:image/png;base64,' + octets.toString('base64') })
    expect(r.status).toBe(400)
    expect(r.body.error).toMatch(/2000/)
  })

  it('accepte un JPEG réel et lit ses dimensions', async () => {
    // JPEG minimal : SOI, APP0 (JFIF), SOF0 16×8, EOI.
    const jpeg = Buffer.from([
      0xff, 0xd8,
      0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00,
      0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x08, 0x00, 0x10, 0x01, 0x01, 0x11, 0x00,
      0xff, 0xd9,
    ])
    const r = await request(app).put('/api/agence').set('Authorization', `Bearer ${tokenA}`)
      .send({ logo: 'data:image/jpeg;base64,' + jpeg.toString('base64') })
    expect(r.status).toBe(200)
  })
})
