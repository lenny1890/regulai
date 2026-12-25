// Contrôle de campagne : plusieurs messages d'un même client réunis dans un rapport.
// Comme pour les dossiers, l'essentiel tient aux cloisons : un compte ne lit, ne
// renomme, ne supprime ni n'alimente jamais la campagne d'un autre. Les analyses
// sont insérées directement en SQL ; pour POST /analyse, le modèle est remplacé
// par un faux, afin de tester le rangement sans appel payant.
import { jest } from '@jest/globals'
import request from 'supertest'
import { query } from '../src/db.js'

// Base distante (Neon) : la création de trois comptes dépasse les 5 s par défaut.
jest.setTimeout(30000)

let appelsModele = 0
let pendantAnalyse = null

// Mêmes noms exportés que le vrai module : un nom manquant fait échouer l'import de server.js.
jest.unstable_mockModule('../src/services/analyseClaude.js', () => ({
  interpreterReponse: () => ({}),
  classerErreurFournisseur: () => null,
  assistantAvecClaude: async () => ({ type: 'reponse', texte: 'test', version: null, reference_ids: [] }),
  analyseAvecClaude: async () => {
    appelsModele++
    if (pendantAnalyse) await pendantAnalyse()
    return {
      score: 62,
      headline: 'Deux points à corriger',
      prompt_version: 'test-1',
      risks: [{ severity: 'high', title: 'Prix de référence absent', why: 'test' }],
      corrected_text: 'Version corrigée du message.',
      corrected_version_possible: true,
    }
  },
}))
const { app } = await import('../src/server.js')

const A = 'test_campagnes_a@regulai.test'
const B = 'test_campagnes_b@regulai.test'
const C = 'test_campagnes_c@regulai.test'
let tokenA, tokenB, tokenC, idA, idB, idC, dossierA, dossierB, campagneB

const TEXTE = 'Profitez de -50 % ce week-end sur tout le site.'
const auth = t => ({ Authorization: `Bearer ${t}` })

async function nouveauCompte(email) {
  await query('DELETE FROM users WHERE email = $1', [email])
  const r = await request(app).post('/api/auth/register').send({ email, password: 'password123' })
  const u = await query('SELECT id FROM users WHERE email = $1', [email])
  // Plan illimité : les tests lancent plusieurs analyses (le modèle est simulé).
  await query("UPDATE users SET plan = 'business' WHERE email = $1", [email])
  return { token: r.body.accessToken, id: u.rows[0].id }
}

// Insère une analyse sans passer par le modèle.
async function insererAnalyse(userId, { campagneId = null, clientId = null, score = 60, risques = [], channel = 'email' } = {}) {
  const r = await query(
    `INSERT INTO analyses (user_id, channel, input_text, score, risks_json, headline, text_hash, client_id, campagne_id)
     VALUES ($1, $2, $3, $4, $5, 'Titre', md5(random()::text), $6, $7) RETURNING id`,
    [userId, channel, TEXTE, score, JSON.stringify(risques), clientId, campagneId]
  )
  return r.rows[0].id
}

beforeAll(async () => {
  ;({ token: tokenA, id: idA } = await nouveauCompte(A))
  ;({ token: tokenB, id: idB } = await nouveauCompte(B))
  ;({ token: tokenC, id: idC } = await nouveauCompte(C))
  dossierA = (await request(app).post('/api/clients').set(auth(tokenA)).send({ nom: 'Boutique A' })).body.id
  dossierB = (await request(app).post('/api/clients').set(auth(tokenB)).send({ nom: 'Client secret de B' })).body.id
  campagneB = (await request(app).post('/api/campagnes').set(auth(tokenB))
    .send({ nom: 'Campagne secrète de B', client_id: dossierB })).body.id
})

afterAll(async () => {
  // Campagnes, analyses et dossiers partent en cascade avec les comptes.
  await query('DELETE FROM users WHERE email = ANY($1)', [[A, B, C]])
  // pool.end() est géré par setup.test.js, dernier fichier exécuté.
})

beforeEach(() => { appelsModele = 0; pendantAnalyse = null })

describe('campagnes : cycle de vie', () => {
  it('crée, liste, lit, renomme et supprime une campagne en conservant ses analyses', async () => {
    const c = await request(app).post('/api/campagnes').set(auth(tokenA))
      .send({ nom: '  Black Friday  ', client_id: dossierA })
    expect(c.status).toBe(201)
    expect(c.body.nom).toBe('Black Friday')
    expect(c.body.client_nom).toBe('Boutique A')

    const email = await insererAnalyse(idA, { campagneId: c.body.id, clientId: dossierA, score: 80, channel: 'email' })
    const sms = await insererAnalyse(idA, { campagneId: c.body.id, clientId: dossierA, score: 35, channel: 'sms',
      risques: [{ severity: 'high' }, { severity: 'high' }, { severity: 'low' }] })

    const l = await request(app).get('/api/campagnes').set(auth(tokenA))
    const ligne = l.body.find(x => x.id === c.body.id)
    expect(ligne).toMatchObject({ nb_messages: 2, pire_score: 35, nb_risques_eleves: 2, client_nom: 'Boutique A' })

    const g = await request(app).get(`/api/campagnes/${c.body.id}`).set(auth(tokenA))
    expect(g.status).toBe(200)
    expect(g.body.nom).toBe('Black Friday')
    expect(g.body.analyses.map(a => a.id)).toEqual([email, sms])
    // Mêmes colonnes que GET /analyses/:id : texte, risques, version corrigée.
    const detail = await request(app).get(`/api/analyses/${email}`).set(auth(tokenA))
    expect(Object.keys(g.body.analyses[0]).sort()).toEqual(Object.keys(detail.body).sort())

    const p = await request(app).patch(`/api/campagnes/${c.body.id}`).set(auth(tokenA)).send({ nom: 'Black Friday 2026' })
    expect(p.status).toBe(200)
    expect(p.body.nom).toBe('Black Friday 2026')

    const d = await request(app).delete(`/api/campagnes/${c.body.id}`).set(auth(tokenA))
    expect(d.status).toBe(204)
    const restantes = await query('SELECT id, campagne_id FROM analyses WHERE id = ANY($1)', [[email, sms]])
    expect(restantes.rows).toHaveLength(2)
    expect(restantes.rows.every(r => r.campagne_id === null)).toBe(true)
    expect((await request(app).get(`/api/campagnes/${c.body.id}`).set(auth(tokenA))).status).toBe(404)
  })

  it('filtre les campagnes par dossier client', async () => {
    const dans = await request(app).post('/api/campagnes').set(auth(tokenA)).send({ nom: 'Dans le dossier', client_id: dossierA })
    const hors = await request(app).post('/api/campagnes').set(auth(tokenA)).send({ nom: 'Sans dossier' })
    const f = await request(app).get(`/api/campagnes?client_id=${dossierA}`).set(auth(tokenA))
    expect(f.body.map(x => x.id)).toContain(dans.body.id)
    expect(f.body.map(x => x.id)).not.toContain(hors.body.id)
    const aucun = await request(app).get('/api/campagnes?client_id=aucun').set(auth(tokenA))
    expect(aucun.body.map(x => x.id)).toContain(hors.body.id)
    expect(aucun.body.map(x => x.id)).not.toContain(dans.body.id)
  })

  it('une campagne vide a 0 message et aucun pire score', async () => {
    const c = await request(app).post('/api/campagnes').set(auth(tokenA)).send({ nom: 'Vide' })
    const ligne = (await request(app).get('/api/campagnes').set(auth(tokenA))).body.find(x => x.id === c.body.id)
    expect(ligne).toMatchObject({ nb_messages: 0, pire_score: null, nb_risques_eleves: 0 })
  })

  it('refuse un nom vide, trop long ou absent', async () => {
    for (const nom of ['', '   ', 'x'.repeat(121), undefined, 42]) {
      const r = await request(app).post('/api/campagnes').set(auth(tokenA)).send({ nom })
      expect(r.status).toBe(400)
    }
    const ok = await request(app).post('/api/campagnes').set(auth(tokenA)).send({ nom: 'x'.repeat(120) })
    expect(ok.status).toBe(201)
  })

  it('plafonne le nombre de campagnes par compte', async () => {
    await query(
      `INSERT INTO campagnes (user_id, nom) SELECT $1, 'Campagne ' || g FROM generate_series(1, 200) g`,
      [idC]
    )
    const r = await request(app).post('/api/campagnes').set(auth(tokenC)).send({ nom: 'La 201e' })
    expect(r.status).toBe(409)
  })
})

describe('campagnes : cloisons entre comptes', () => {
  it("ne laisse jamais voir la campagne d'un autre compte", async () => {
    const l = await request(app).get('/api/campagnes').set(auth(tokenA))
    expect(l.body.map(c => c.id)).not.toContain(campagneB)
    expect((await request(app).get(`/api/campagnes/${campagneB}`).set(auth(tokenA))).status).toBe(404)
  })

  it("ne laisse ni renommer ni supprimer la campagne d'un autre compte", async () => {
    const p = await request(app).patch(`/api/campagnes/${campagneB}`).set(auth(tokenA)).send({ nom: 'piratée' })
    expect(p.status).toBe(404)
    expect((await request(app).delete(`/api/campagnes/${campagneB}`).set(auth(tokenA))).status).toBe(404)
    const encore = await query('SELECT nom FROM campagnes WHERE id = $1', [campagneB])
    expect(encore.rows[0].nom).toBe('Campagne secrète de B')
  })

  it("refuse de créer une campagne dans le dossier d'un autre compte", async () => {
    const r = await request(app).post('/api/campagnes').set(auth(tokenA)).send({ nom: 'Intrus', client_id: dossierB })
    expect(r.status).toBe(404)
  })

  it("refuse d'analyser dans la campagne d'un autre compte, avant tout appel au modèle", async () => {
    const r = await request(app).post('/api/analyse').set(auth(tokenA))
      .send({ text: TEXTE, channel: 'email', campagne_id: campagneB })
    expect(r.status).toBe(404)
    expect(appelsModele).toBe(0)
    const rien = await query('SELECT 1 FROM analyses WHERE campagne_id = $1', [campagneB])
    expect(rien.rows).toHaveLength(0)
  })
})

describe('campagnes : identifiants mal formés', () => {
  it('répondent 400, jamais 500', async () => {
    const mal = "1' OR '1'='1"
    expect((await request(app).get('/api/campagnes/pas-un-uuid').set(auth(tokenA))).status).toBe(400)
    expect((await request(app).patch('/api/campagnes/pas-un-uuid').set(auth(tokenA)).send({ nom: 'x' })).status).toBe(400)
    expect((await request(app).delete('/api/campagnes/pas-un-uuid').set(auth(tokenA))).status).toBe(400)
    expect((await request(app).get('/api/campagnes?client_id=pas-un-uuid').set(auth(tokenA))).status).toBe(400)
    expect((await request(app).post('/api/campagnes').set(auth(tokenA)).send({ nom: 'x', client_id: mal })).status).toBe(400)
    const a = await request(app).post('/api/analyse').set(auth(tokenA)).send({ text: TEXTE, channel: 'email', campagne_id: mal })
    expect(a.status).toBe(400)
    expect(appelsModele).toBe(0)
  })
})

describe('POST /analyse dans une campagne', () => {
  it('range le message dans la campagne et renvoie campagne_id', async () => {
    const c = await request(app).post('/api/campagnes').set(auth(tokenA)).send({ nom: 'Rangement' })
    const r = await request(app).post('/api/analyse').set(auth(tokenA))
      .send({ text: TEXTE, channel: 'email', campagne_id: c.body.id })
    expect(r.status).toBe(200)
    expect(r.body.campagne_id).toBe(c.body.id)
    const ligne = await query('SELECT campagne_id FROM analyses WHERE id = $1', [r.body.id])
    expect(ligne.rows[0].campagne_id).toBe(c.body.id)
  })

  it("hérite du dossier client de la campagne quand la requête n'en précise pas", async () => {
    const c = await request(app).post('/api/campagnes').set(auth(tokenA)).send({ nom: 'Héritage', client_id: dossierA })
    const r = await request(app).post('/api/analyse').set(auth(tokenA))
      .send({ text: TEXTE, channel: 'sms', campagne_id: c.body.id })
    expect(r.status).toBe(200)
    expect(r.body.client_id).toBe(dossierA)
    expect(r.body.client_nom).toBe('Boutique A')
    const ligne = await query('SELECT client_id FROM analyses WHERE id = $1', [r.body.id])
    expect(ligne.rows[0].client_id).toBe(dossierA)
  })

  it("refuse un dossier explicite différent de celui de la campagne, avant l'appel au modèle", async () => {
    const autre = (await request(app).post('/api/clients').set(auth(tokenA)).send({ nom: 'Autre client' })).body.id
    const c = await request(app).post('/api/campagnes').set(auth(tokenA)).send({ nom: 'Explicite', client_id: dossierA })
    const avant = await query("SELECT COUNT(*)::int AS n FROM analyses WHERE campagne_id = $1", [c.body.id])
    const r = await request(app).post('/api/analyse').set(auth(tokenA))
      .send({ text: TEXTE, channel: 'email', campagne_id: c.body.id, client_id: autre })
    expect(r.status).toBe(409)
    const apres = await query("SELECT COUNT(*)::int AS n FROM analyses WHERE campagne_id = $1", [c.body.id])
    expect(apres.rows[0].n).toBe(avant.rows[0].n)
  })

  it('accepte le dossier explicite quand il est celui de la campagne', async () => {
    const c = await request(app).post('/api/campagnes').set(auth(tokenA)).send({ nom: 'Même dossier', client_id: dossierA })
    const r = await request(app).post('/api/analyse').set(auth(tokenA))
      .send({ text: TEXTE, channel: 'email', campagne_id: c.body.id, client_id: dossierA })
    expect(r.status).toBe(200)
    expect(r.body.client_id).toBe(dossierA)
  })

  it("conserve l'analyse, hors campagne, si la campagne est supprimée pendant l'analyse", async () => {
    const c = await request(app).post('/api/campagnes').set(auth(tokenA)).send({ nom: 'Éphémère', client_id: dossierA })
    // La suppression survient pendant l'appel au modèle (plusieurs dizaines de secondes en vrai).
    pendantAnalyse = () => query('DELETE FROM campagnes WHERE id = $1', [c.body.id])
    const r = await request(app).post('/api/analyse').set(auth(tokenA))
      .send({ text: TEXTE, channel: 'email', campagne_id: c.body.id })
    expect(r.status).toBe(200)
    expect(r.body.campagne_id).toBeNull()
    const ligne = await query('SELECT campagne_id FROM analyses WHERE id = $1', [r.body.id])
    expect(ligne.rows).toHaveLength(1)
    expect(ligne.rows[0].campagne_id).toBeNull()
  })

  it("conserve l'analyse sans dossier si le dossier hérité est supprimé pendant l'analyse", async () => {
    const dossier = (await request(app).post('/api/clients').set(auth(tokenA)).send({ nom: 'Dossier éphémère' })).body.id
    const c = await request(app).post('/api/campagnes').set(auth(tokenA)).send({ nom: 'Dossier perdu', client_id: dossier })
    pendantAnalyse = () => query('DELETE FROM clients WHERE id = $1', [dossier])
    const r = await request(app).post('/api/analyse').set(auth(tokenA))
      .send({ text: TEXTE, channel: 'email', campagne_id: c.body.id })
    expect(r.status).toBe(200)
    expect(r.body.client_id).toBeNull()
    expect(r.body.campagne_id).toBe(c.body.id)
  })
})

describe('compte de démonstration partagé', () => {
  it('lit ses campagnes mais ne peut ni en créer, ni en renommer, ni en supprimer', async () => {
    const demo = await request(app).post('/api/auth/demo')
    if (demo.status !== 200) return  // pas de compte de démo dans cette base : rien à vérifier
    const t = demo.body.accessToken
    const liste = await request(app).get('/api/campagnes').set(auth(t))
    expect(liste.status).toBe(200)
    expect((await request(app).post('/api/campagnes').set(auth(t)).send({ nom: 'Défacement' })).status).toBe(403)
    const une = liste.body[0]
    if (une) {
      expect((await request(app).get(`/api/campagnes/${une.id}`).set(auth(t))).status).toBe(200)
      expect((await request(app).patch(`/api/campagnes/${une.id}`).set(auth(t)).send({ nom: 'Défacement' })).status).toBe(403)
      expect((await request(app).delete(`/api/campagnes/${une.id}`).set(auth(t))).status).toBe(403)
    }
  })

  it("n'ajoute aucun message à la campagne partagée, avant l'appel au modèle", async () => {
    const demo = await request(app).post('/api/auth/demo')
    if (demo.status !== 200) return
    const t = demo.body.accessToken
    const une = (await request(app).get('/api/campagnes').set(auth(t))).body[0]
    if (!une) return  // seed non rejoué : pas de campagne de démonstration
    const avant = await query('SELECT COUNT(*)::int AS n FROM analyses WHERE campagne_id = $1', [une.id])
    const r = await request(app).post('/api/analyse').set(auth(t))
      .send({ text: TEXTE, channel: 'email', campagne_id: une.id })
    expect(r.status).toBe(403)
    const apres = await query('SELECT COUNT(*)::int AS n FROM analyses WHERE campagne_id = $1', [une.id])
    expect(apres.rows[0].n).toBe(avant.rows[0].n)
  })
})
