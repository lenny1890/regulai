// Webhook Stripe : seul un événement signé par Stripe peut changer un abonnement.
import request from 'supertest'
import Stripe from 'stripe'
import { app } from '../src/server.js'
import { query } from '../src/db.js'

const EMAIL = 'test_webhook@regulai.test'
const SECRET = 'whsec_secret_de_test'
const stripe = new Stripe('sk_test_factice')
let userId

const evenement = () => JSON.stringify({
  id: 'evt_test',
  object: 'event',
  type: 'checkout.session.completed',
  data: { object: { metadata: { user_id: userId, plan: 'agency' } } },
})
const planActuel = async () =>
  (await query('SELECT plan FROM users WHERE id = $1', [userId])).rows[0].plan
const envoyer = (type = 'application/json') =>
  request(app).post('/api/billing/webhook').set('Content-Type', type)

beforeAll(async () => {
  await query('DELETE FROM users WHERE email = $1', [EMAIL])
  await request(app).post('/api/auth/register').send({ email: EMAIL, password: 'password123' })
  userId = (await query('SELECT id FROM users WHERE email = $1', [EMAIL])).rows[0].id
})

beforeEach(async () => {
  process.env.STRIPE_WEBHOOK_SECRET = SECRET
  await query("UPDATE users SET plan = 'free' WHERE id = $1", [userId])
})

afterAll(async () => {
  delete process.env.STRIPE_WEBHOOK_SECRET
  await query('DELETE FROM users WHERE email = $1', [EMAIL])
  // pool.end() est géré par setup.test.js, dernier fichier exécuté.
})

describe('webhook Stripe', () => {
  it.each(['application/json', 'application/json; charset=utf-8', 'text/plain'])(
    'reste fermé sans secret configuré (%s)', async (type) => {
      delete process.env.STRIPE_WEBHOOK_SECRET
      const r = await envoyer(type).send(evenement())
      expect(await planActuel()).toBe('free')
      expect(r.status).toBe(503)
    })

  it('refuse un événement sans signature', async () => {
    const r = await envoyer().send(evenement())
    expect(await planActuel()).toBe('free')
    expect(r.status).toBe(400)
  })

  it('refuse une signature faite avec un autre secret', async () => {
    const corps = evenement()
    const sig = stripe.webhooks.generateTestHeaderString({ payload: corps, secret: 'whsec_faux' })
    const r = await envoyer().set('stripe-signature', sig).send(corps)
    expect(await planActuel()).toBe('free')
    expect(r.status).toBe(400)
  })

  it('accepte un événement correctement signé', async () => {
    const corps = evenement()
    const sig = stripe.webhooks.generateTestHeaderString({ payload: corps, secret: SECRET })
    const r = await envoyer().set('stripe-signature', sig).send(corps)
    expect(r.status).toBe(200)
    expect(await planActuel()).toBe('agency')
  })
})
