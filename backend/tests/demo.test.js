// Démonstration publique : chaque visiteur est isolé des autres, et tous les appels au
// modèle partagent un plafond journalier. Le modèle est simulé : aucun appel payant.
import { jest } from '@jest/globals'
import request from 'supertest'
import { query } from '../src/db.js'

let appels = 0
let reponseAssistant
const resultat = () => ({
  score: 80, risks: [], corrected_text: 'Texte corrigé', corrected_version_possible: true, changements: [],
})
jest.unstable_mockModule('../src/services/analyseClaude.js', () => ({
  analyseAvecClaude: async () => { appels++; return resultat() },
  assistantAvecClaude: async () => { appels++; return reponseAssistant },
}))

const EMAIL = 'test_demo_modele@regulai.test'
process.env.DEMO_EMAIL = EMAIL
process.env.DEMO_QUOTA_JOUR = '3'
const { app } = await import('../src/server.js')

const auth = t => ({ Authorization: `Bearer ${t}` })
const crees = []
async function visiteur() {
  const r = await request(app).post('/api/auth/demo')
  expect(r.status).toBe(200)
  const id = JSON.parse(Buffer.from(r.body.accessToken.split('.')[1], 'base64url')).sub
  crees.push(id)
  return { t: r.body.accessToken, id, cookie: r.headers['set-cookie'][0].split(';')[0] }
}
const analyser = (v, text) => request(app).post('/api/analyse').set(auth(v.t)).send({ text, channel: 'email' })

beforeAll(async () => {
  await query('DELETE FROM users WHERE email = $1', [EMAIL])
  await query("INSERT INTO users (email, password_hash, plan) VALUES ($1, '!', 'business')", [EMAIL])
})
beforeEach(async () => {
  appels = 0
  reponseAssistant = { type: 'reponse', texte: 'Bonjour', reference_ids: [] }
  await query('UPDATE users SET analyses_count_month = 0, analyses_reset_at = NOW() WHERE email = $1', [EMAIL])
})
afterAll(async () => {
  await query('DELETE FROM users WHERE id = ANY($1) OR email = $2', [crees, EMAIL])
  // pool.end() est géré par setup.test.js, dernier fichier exécuté.
})

describe('isolement des visiteurs', () => {
  it('donne à chacun les exemples, et ne montre jamais le texte des autres', async () => {
    const [a, b] = [await visiteur(), await visiteur()]
    expect(a.id).not.toBe(b.id)
    const secret = 'Texte confidentiel du visiteur A, à ne montrer à personne.'
    const cree = await analyser(a, secret)
    expect(cree.status).toBe(200)

    const deA = await request(app).get('/api/analyses').set(auth(a.t))
    const deB = await request(app).get('/api/analyses').set(auth(b.t))
    expect(deA.body).toHaveLength(4)
    expect(deB.body).toHaveLength(3)
    expect(deB.body.some(x => x.id === cree.body.id)).toBe(false)
    expect(JSON.stringify((await request(app).get('/api/dashboard').set(auth(b.t))).body)).not.toContain(cree.body.id)
    expect((await request(app).get(`/api/analyses/${cree.body.id}`).set(auth(b.t))).status).toBe(404)
    expect((await request(app).post(`/api/analyses/${cree.body.id}/assistant`).set(auth(b.t)).send({ message: 'Lis-moi' })).status).toBe(404)
    const doublon = await request(app).post('/api/analyse/check-duplicate').set(auth(b.t)).send({ text_hash: cree.body.text_hash })
    expect(doublon.body.duplicate).toBeNull()
  })

  it('retrouve le même espace au retour du visiteur', async () => {
    const a = await visiteur()
    const r = await request(app).post('/api/auth/refresh').set('Cookie', a.cookie)
    expect(JSON.parse(Buffer.from(r.body.accessToken.split('.')[1], 'base64url')).sub).toBe(a.id)
  })

  it("ne renouvelle plus une session de l'ancien compte partagé", async () => {
    const a = await visiteur()
    await query('UPDATE refresh_tokens SET user_id = (SELECT id FROM users WHERE email = $1) WHERE user_id = $2', [EMAIL, a.id])
    expect((await request(app).post('/api/auth/refresh').set('Cookie', a.cookie)).status).toBe(401)
  })

  it("refuse l'inscription avec une adresse de visiteur", async () => {
    const r = await request(app).post('/api/auth/register').send({ email: 'X@Visiteur.invalid ', password: 'password123' })
    expect(r.status).toBe(400)
  })
})

describe('plafond du jour', () => {
  it('est commun à tous les visiteurs, même pour des demandes simultanées', async () => {
    const vs = [await visiteur(), await visiteur()]
    const r = await Promise.all([0, 1, 2, 3, 4, 5].map(i => analyser(vs[i % 2], `Texte simultané ${i}`)))
    expect(r.filter(x => x.status === 200)).toHaveLength(3)
    expect(r.filter(x => x.status === 429)).toHaveLength(3)
    expect(appels).toBe(3)
  })

  it("compte l'assistant : un appel par réponse, deux par réécriture", async () => {
    const a = await visiteur()
    const id = (await request(app).get('/api/analyses').set(auth(a.t))).body[0].id
    const demander = () => request(app).post(`/api/analyses/${id}/assistant`).set(auth(a.t)).send({ message: 'Aide-moi' })
    expect((await demander()).status).toBe(200)
    reponseAssistant = { type: 'reecriture', texte: 'Voici', version: 'Nouvelle version', reference_ids: [] }
    expect((await demander()).status).toBe(200)
    expect(appels).toBe(3)
    expect((await demander()).status).toBe(429)
    expect(appels).toBe(3)
  })

  it('repart à zéro le lendemain', async () => {
    const a = await visiteur()
    await query("UPDATE users SET analyses_count_month = 3, analyses_reset_at = NOW() - interval '1 day' WHERE email = $1", [EMAIL])
    expect((await analyser(a, 'Texte du lendemain')).status).toBe(200)
  })
})

describe('effacement', () => {
  it('supprime les visiteurs de plus de 7 jours, et eux seuls', async () => {
    const [vieux, recent] = [await visiteur(), await visiteur()]
    await query("UPDATE users SET created_at = NOW() - interval '8 days' WHERE id = ANY($1)", [[vieux.id]])
    await query("UPDATE users SET created_at = NOW() - interval '90 days' WHERE email = $1", [EMAIL])
    process.env.CRON_SECRET = 'secret-de-test'
    const r = await request(app).get('/api/maintenance/purge').set('Authorization', 'Bearer secret-de-test')
    delete process.env.CRON_SECRET
    expect(r.body.visiteurs).toBeGreaterThanOrEqual(1)
    const reste = await query('SELECT id FROM users WHERE id = ANY($1) OR email = $2', [[vieux.id, recent.id], EMAIL])
    expect(reste.rows).toHaveLength(2)
    expect((await query('SELECT 1 FROM analyses WHERE user_id = $1', [vieux.id])).rows).toHaveLength(0)
  })
})
