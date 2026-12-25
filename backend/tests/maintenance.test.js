// Purge des analyses arrivées à leur date d'effacement (12 mois, cf. politique de confidentialité).
import request from 'supertest'
import { app } from '../src/server.js'
import { query } from '../src/db.js'

const EMAIL = 'test_purge@regulai.test'
let userId

beforeAll(async () => {
  await query('DELETE FROM users WHERE email = $1', [EMAIL])
  await request(app).post('/api/auth/register').send({ email: EMAIL, password: 'password123' })
  userId = (await query('SELECT id FROM users WHERE email = $1', [EMAIL])).rows[0].id
})

afterAll(async () => {
  delete process.env.CRON_SECRET
  await query('DELETE FROM users WHERE email = $1', [EMAIL])
  // pool.end() est géré par setup.test.js, dernier fichier exécuté.
})

describe('purge des analyses', () => {
  it('reste fermée sans secret configuré', async () => {
    delete process.env.CRON_SECRET
    expect((await request(app).get('/api/maintenance/purge')).status).toBe(503)
  })

  it('refuse un secret absent ou faux', async () => {
    process.env.CRON_SECRET = 'secret-de-test'
    expect((await request(app).get('/api/maintenance/purge')).status).toBe(401)
    expect((await request(app).get('/api/maintenance/purge').set('Authorization', 'Bearer faux')).status).toBe(401)
  })

  it("efface les analyses échues et garde les autres", async () => {
    process.env.CRON_SECRET = 'secret-de-test'
    const echue = (await query(
      `INSERT INTO analyses (user_id, channel, input_text, score, risks_json, purge_at)
       VALUES ($1, 'email', 'ancienne', 50, '[]', NOW() - INTERVAL '1 day') RETURNING id`, [userId])).rows[0].id
    const recente = (await query(
      `INSERT INTO analyses (user_id, channel, input_text, score, risks_json)
       VALUES ($1, 'email', 'récente', 50, '[]') RETURNING id`, [userId])).rows[0].id
    const r = await request(app).get('/api/maintenance/purge').set('Authorization', 'Bearer secret-de-test')
    expect(r.status).toBe(200)
    expect(r.body.effacees).toBeGreaterThanOrEqual(1)
    const restantes = (await query('SELECT id FROM analyses WHERE id = ANY($1)', [[echue, recente]])).rows.map(x => x.id)
    expect(restantes).toEqual([recente])
  })
})
