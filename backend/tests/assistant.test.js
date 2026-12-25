// Assistant de l'écran de résultat et version retenue (docs/plans/2026-11-18-ecran-resultat.md, § 3).
// Le compte Anthropic n'a plus de crédit : le modèle est TOUJOURS simulé ici. Ce qui
// compte : les cloisons entre comptes, les plafonds, la revérification de chaque
// réécriture et le choix de la version par identifiant d'échange uniquement.
import { jest } from '@jest/globals'
import request from 'supertest'
import { query } from '../src/db.js'
import { resoudreChangements } from '../src/services/referentiel.js'

jest.setTimeout(30000)

// Réponses simulées, réglées par chaque test.
let reponseAssistant = null
let erreurAssistant = null
let resultatReverif = null
const appelsAssistant = []
const appelsReverif = []

// Mêmes noms exportés que le vrai module (services/analyseClaude.js).
jest.unstable_mockModule('../src/services/analyseClaude.js', () => ({
  interpreterReponse: () => ({}),
  classerErreurFournisseur: () => null,
  analyseAvecClaude: async (texte, canal, options) => {
    appelsReverif.push({ texte, canal, options })
    return resultatReverif
  },
  assistantAvecClaude: async (canal, contexte) => {
    appelsAssistant.push({ canal, contexte })
    if (erreurAssistant) throw erreurAssistant
    return reponseAssistant
  },
}))
const { app } = await import('../src/server.js')

const A = 'test_assistant_a@regulai.test'
const B = 'test_assistant_b@regulai.test'
const auth = t => ({ Authorization: `Bearer ${t}` })
const ORIGINE = 'Objet : SOLDES Black Friday\n\nJusqu’à -70 % sur tout le site, 39,90 € au lieu de 129 €.'
const CORRIGE = 'Objet : Promotions Black Friday\n\nJusqu’à -70 % sur une sélection, 39,90 € au lieu de 129 €.\n\n[lien de désinscription]'
let tokenA, tokenB, idA, idB

async function nouveauCompte(email) {
  await query('DELETE FROM users WHERE email = $1', [email])
  const r = await request(app).post('/api/auth/register').send({ email, password: 'password123' })
  const u = await query('SELECT id FROM users WHERE email = $1', [email])
  return { token: r.body.accessToken, id: u.rows[0].id }
}

async function nouvelleAnalyse(userId, champs = {}) {
  const r = await query(
    `INSERT INTO analyses (user_id, channel, input_text, score, risks_json, headline, text_hash,
                           corrected_text, corrected_version_possible, verifications_hors_texte)
     VALUES ($1, 'email', $2, 55, $3, 'Titre', md5(random()::text), $4, $5, $6) RETURNING id`,
    [userId, champs.input_text ?? ORIGINE,
     JSON.stringify(champs.risques ?? [{ severity: 'high', title: 'Soldes hors période', reference_id: 'conso-L121-2' }]),
     champs.corrected_text === undefined ? CORRIGE : champs.corrected_text,
     champs.corrected_version_possible ?? true,
     JSON.stringify(['Le prix barré est-il le plus bas des 30 derniers jours ?'])]
  )
  return r.rows[0].id
}

async function inserer(userId, analyseId, role, type, n = 1) {
  await query(
    `INSERT INTO assistant_echanges (user_id, analyse_id, role, type, contenu, version_json)
     SELECT $1, $2, $3, $4, 'x', $5 FROM generate_series(1, $6)`,
    [userId, analyseId, role, type, JSON.stringify(type === 'reecriture' ? { texte: 'v', sources: [] } : { sources: [] }), n]
  )
}

const nbEchanges = async analyseId =>
  (await query('SELECT COUNT(*)::int AS n FROM assistant_echanges WHERE analyse_id = $1', [analyseId])).rows[0].n

const reecriture = version => ({ type: 'reecriture', texte: 'Voici une version plus courte.', version, reference_ids: [] })
const reverifPropre = { risks: [], corrected_version_possible: true, changements: [], verifications_hors_texte: [], prompt_version: 'test' }

beforeAll(async () => {
  ;({ token: tokenA, id: idA } = await nouveauCompte(A))
  ;({ token: tokenB, id: idB } = await nouveauCompte(B))
})

afterAll(async () => {
  // Analyses et échanges partent en cascade avec les comptes.
  await query('DELETE FROM users WHERE email = ANY($1)', [[A, B]])
  // pool.end() est géré par setup.test.js, dernier fichier exécuté.
})

beforeEach(() => {
  reponseAssistant = { type: 'reponse', texte: 'Réponse.', version: null, reference_ids: [] }
  erreurAssistant = null
  resultatReverif = reverifPropre
  appelsAssistant.length = 0
  appelsReverif.length = 0
})

describe('assistant : validations et cloisons', () => {
  it('répond 400 sur un identifiant mal formé, jamais 500', async () => {
    expect((await request(app).get('/api/analyses/pas-un-uuid/assistant').set(auth(tokenA))).status).toBe(400)
    expect((await request(app).post('/api/analyses/pas-un-uuid/assistant').set(auth(tokenA)).send({ message: 'x' })).status).toBe(400)
    expect((await request(app).post('/api/analyses/pas-un-uuid/version-retenue').set(auth(tokenA)).send({ echange_id: null })).status).toBe(400)
    expect(appelsAssistant).toHaveLength(0)
  })

  it('refuse un message vide ou de plus de 1 000 caractères', async () => {
    const id = await nouvelleAnalyse(idA)
    for (const message of ['', '   ', 'x'.repeat(1001), undefined, 42]) {
      expect((await request(app).post(`/api/analyses/${id}/assistant`).set(auth(tokenA)).send({ message })).status).toBe(400)
    }
    expect((await request(app).post(`/api/analyses/${id}/assistant`).set(auth(tokenA)).send({ message: 'x'.repeat(1000) })).status).toBe(200)
  })

  it("ne laisse ni lire ni utiliser l'assistant de l'analyse d'un autre compte, avant tout appel au modèle", async () => {
    const deB = await nouvelleAnalyse(idB)
    await inserer(idB, deB, 'utilisateur', 'reponse')
    expect((await request(app).get(`/api/analyses/${deB}/assistant`).set(auth(tokenA))).status).toBe(404)
    expect((await request(app).post(`/api/analyses/${deB}/assistant`).set(auth(tokenA)).send({ message: 'Plus court' })).status).toBe(404)
    expect(appelsAssistant).toHaveLength(0)
    expect(await nbEchanges(deB)).toBe(1)
  })
})

describe('assistant : réponses et réécritures', () => {
  it('une réponse ne déclenche pas de revérification, et un reference_id inconnu est retiré', async () => {
    const id = await nouvelleAnalyse(idA)
    reponseAssistant = { type: 'reponse', texte: 'Le mot soldes est réservé aux périodes légales.', version: null, reference_ids: ['conso-L121-2', 'article-invente-123'] }
    const r = await request(app).post(`/api/analyses/${id}/assistant`).set(auth(tokenA)).send({ message: 'Puis-je garder « Soldes » ?' })
    expect(r.status).toBe(200)
    expect(r.body.echange).toMatchObject({ role: 'assistant', type: 'reponse', contenu: 'Le mot soldes est réservé aux périodes légales.', version: null })
    expect(r.body.echange.sources.map(s => s.reference_id)).toEqual(['conso-L121-2'])
    expect(r.body.echange.sources[0]).toHaveProperty('citation')
    expect(JSON.stringify(r.body)).not.toContain('article-invente-123')
    expect(r.body).toMatchObject({ reecritures_utilisees: 0, reecritures_max: 5 })
    expect(appelsReverif).toHaveLength(0)
    // Contexte : texte d'origine, version actuelle, points relevés et questions au client.
    const ctx = appelsAssistant[0].contexte
    expect(ctx).toContain('SOLDES Black Friday')
    expect(ctx).toContain('Promotions Black Friday')
    expect(ctx).toContain('Soldes hors période')
    expect(ctx).toContain('Le prix barré est-il le plus bas')
    expect(ctx).toContain('Puis-je garder « Soldes » ?')
  })

  it('une réécriture est revérifiée par le moteur complet sur la nouvelle version, puis comptée', async () => {
    const id = await nouvelleAnalyse(idA)
    const version = 'Objet : Black Friday\n\n-70 % sur une sélection, 29,90 € au lieu de 129 €. [lien de désinscription]'
    reponseAssistant = reecriture(version)
    const r = await request(app).post(`/api/analyses/${id}/assistant`).set(auth(tokenA)).send({ message: 'Plus court' })
    expect(r.status).toBe(200)
    expect(appelsReverif).toHaveLength(1)
    expect(appelsReverif[0].texte).toBe(version)
    expect(appelsReverif[0].canal).toBe('email')
    expect(r.body.echange.type).toBe('reecriture')
    expect(r.body.echange.version).toMatchObject({ texte: version, verdict: 'rien', nb_points: 0, demande: 'Plus court' })
    // Garde-fou des chiffres inventés, appliqué côté serveur.
    expect(r.body.echange.version.faits_ajoutes).toEqual(['29.90'])
    expect(r.body.reecritures_utilisees).toBe(1)

    const h = await request(app).get(`/api/analyses/${id}/assistant`).set(auth(tokenA))
    expect(h.status).toBe(200)
    expect(h.body.echanges.map(e => e.role)).toEqual(['utilisateur', 'assistant'])
    expect(h.body.echanges[0].contenu).toBe('Plus court')
    expect(h.body).toMatchObject({ reecritures_utilisees: 1, reecritures_max: 5, messages_utilises: 1, messages_max: 30 })
  })

  it('une réécriture où la revérification relève des points est renvoyée quand même, avec ces points', async () => {
    const id = await nouvelleAnalyse(idA)
    reponseAssistant = reecriture('Objet : SOLDES\n\nDernières heures !')
    resultatReverif = {
      ...reverifPropre,
      risks: [{ severity: 'high', title: 'Soldes hors période' }, { severity: 'medium', title: 'Urgence artificielle' }],
    }
    const r = await request(app).post(`/api/analyses/${id}/assistant`).set(auth(tokenA)).send({ message: 'Garde Soldes' })
    expect(r.status).toBe(200)
    expect(r.body.echange.version).toMatchObject({ verdict: 'corriger', nb_points: 2 })
    expect(r.body.echange.version.risques.map(x => x.title)).toEqual(['Soldes hors période', 'Urgence artificielle'])
  })

  it('quand la revérification sait corriger les points, c’est sa version corrigée qui est proposée', async () => {
    const id = await nouvelleAnalyse(idA)
    reponseAssistant = reecriture('Objet : SOLDES fun\n\n-70 % sur TOUT le site !')
    resultatReverif = {
      ...reverifPropre,
      risks: [{ severity: 'high', title: 'Soldes hors période' }],
      corrected_version_possible: true,
      corrected_text: 'Objet : Promos fun\n\n-70 % sur une sélection [produits concernés] !',
    }
    const r = await request(app).post(`/api/analyses/${id}/assistant`).set(auth(tokenA)).send({ message: 'Plus fun' })
    expect(r.status).toBe(200)
    expect(r.body.echange.version).toMatchObject({
      texte: 'Objet : Promos fun\n\n-70 % sur une sélection [produits concernés] !',
      texte_assistant: 'Objet : SOLDES fun\n\n-70 % sur TOUT le site !',
      corrigee_auto: true, nb_points: 0, nb_points_corriges: 1,
    })
  })

  it('une erreur du modèle répond 503 avec le message habituel, sans rien enregistrer ni compter', async () => {
    const id = await nouvelleAnalyse(idA)
    erreurAssistant = new Error('ML_INDISPONIBLE')
    const r = await request(app).post(`/api/analyses/${id}/assistant`).set(auth(tokenA)).send({ message: 'Plus court' })
    expect(r.status).toBe(503)
    expect(r.body.error).toMatch(/momentanément indisponible/)
    expect(await nbEchanges(id)).toBe(0)
  })

  it('une réponse illisible du modèle répond 502', async () => {
    const id = await nouvelleAnalyse(idA)
    reponseAssistant = { type: 'reponse', texte: '', version: null }
    const r = await request(app).post(`/api/analyses/${id}/assistant`).set(auth(tokenA)).send({ message: 'Bonjour' })
    expect(r.status).toBe(502)
    expect(await nbEchanges(id)).toBe(0)
  })
})

describe('assistant : plafonds', () => {
  it('refuse une sixième réécriture (409) sans revérification ni enregistrement', async () => {
    const id = await nouvelleAnalyse(idA)
    await inserer(idA, id, 'assistant', 'reecriture', 5)
    reponseAssistant = reecriture('Objet : Black Friday\n\nUne sixième version.')
    const avant = await nbEchanges(id)
    const r = await request(app).post(`/api/analyses/${id}/assistant`).set(auth(tokenA)).send({ message: 'Encore plus court' })
    expect(r.status).toBe(409)
    expect(appelsReverif).toHaveLength(0)
    expect(await nbEchanges(id)).toBe(avant)
    // Les questions restent possibles une fois le plafond de réécritures atteint.
    reponseAssistant = { type: 'reponse', texte: 'Oui.', version: null, reference_ids: [] }
    expect((await request(app).post(`/api/analyses/${id}/assistant`).set(auth(tokenA)).send({ message: 'Une question' })).status).toBe(200)
  })

  it('refuse un 31e message (409) avant tout appel au modèle', async () => {
    const id = await nouvelleAnalyse(idA)
    await inserer(idA, id, 'utilisateur', 'reponse', 30)
    const r = await request(app).post(`/api/analyses/${id}/assistant`).set(auth(tokenA)).send({ message: 'Encore une question' })
    expect(r.status).toBe(409)
    expect(appelsAssistant).toHaveLength(0)
  })
})

describe('version retenue', () => {
  it("se choisit par l'identifiant d'une réécriture revérifiée, figure dans GET /analyses/:id, et revient à null", async () => {
    const id = await nouvelleAnalyse(idA)
    const version = 'Objet : Black Friday\n\nVersion choisie.'
    reponseAssistant = reecriture(version)
    const r = await request(app).post(`/api/analyses/${id}/assistant`).set(auth(tokenA)).send({ message: 'Plus court' })
    const echangeId = r.body.echange.id

    const c = await request(app).post(`/api/analyses/${id}/version-retenue`).set(auth(tokenA)).send({ echange_id: echangeId })
    expect(c.status).toBe(200)
    expect(c.body.version_retenue).toMatchObject({ echange_id: echangeId, texte: version, verdict: 'rien' })

    const g = await request(app).get(`/api/analyses/${id}`).set(auth(tokenA))
    expect(g.body.version_retenue).toMatchObject({ echange_id: echangeId, texte: version, nb_points: 0 })
    expect(g.body).not.toHaveProperty('version_retenue_json')

    // La version actuelle transmise à l'assistant devient la version retenue.
    reponseAssistant = { type: 'reponse', texte: 'Ok.', version: null, reference_ids: [] }
    await request(app).post(`/api/analyses/${id}/assistant`).set(auth(tokenA)).send({ message: 'Et maintenant ?' })
    expect(appelsAssistant.at(-1).contexte).toContain('Version choisie.')

    const n = await request(app).post(`/api/analyses/${id}/version-retenue`).set(auth(tokenA)).send({ echange_id: null })
    expect(n.status).toBe(200)
    expect(n.body.version_retenue).toBeNull()
    expect((await request(app).get(`/api/analyses/${id}`).set(auth(tokenA))).body.version_retenue).toBeNull()
  })

  it("refuse un texte libre, une réponse, l'échange d'une autre analyse ou d'un autre compte", async () => {
    const id = await nouvelleAnalyse(idA)
    const autre = await nouvelleAnalyse(idA)
    reponseAssistant = reecriture('Objet : x\n\nAutre analyse.')
    const ech = (await request(app).post(`/api/analyses/${autre}/assistant`).set(auth(tokenA)).send({ message: 'Plus court' })).body.echange.id
    reponseAssistant = { type: 'reponse', texte: 'Une réponse.', version: null, reference_ids: [] }
    const rep = (await request(app).post(`/api/analyses/${id}/assistant`).set(auth(tokenA)).send({ message: 'Question' })).body.echange.id
    const deB = await nouvelleAnalyse(idB)
    await inserer(idB, deB, 'assistant', 'reecriture')
    const echB = (await query('SELECT id FROM assistant_echanges WHERE analyse_id = $1', [deB])).rows[0].id

    const envoyer = corps => request(app).post(`/api/analyses/${id}/version-retenue`).set(auth(tokenA)).send(corps)
    expect((await envoyer({ texte: 'Texte libre injecté' })).status).toBe(400)
    expect((await envoyer({ echange_id: 'Texte libre injecté' })).status).toBe(400)
    expect((await envoyer({ echange_id: ech })).status).toBe(404)
    expect((await envoyer({ echange_id: rep })).status).toBe(404)
    expect((await envoyer({ echange_id: echB })).status).toBe(404)
    // Ni l'analyse de B, ni son échange.
    expect((await request(app).post(`/api/analyses/${deB}/version-retenue`).set(auth(tokenA)).send({ echange_id: echB })).status).toBe(404)
    const lignes = await query('SELECT version_retenue_echange_id FROM analyses WHERE id = ANY($1)', [[id, deB]])
    expect(lignes.rows.every(l => l.version_retenue_echange_id === null)).toBe(true)
  })
})

describe('compte de démonstration', () => {
  it('a 2 réécritures par analyse et reçoit 403 sur la version retenue', async () => {
    const demo = await request(app).post('/api/auth/demo')
    if (demo.status !== 200) return  // pas de compte de démo dans cette base : rien à vérifier
    const t = demo.body.accessToken
    const demoId = (await query('SELECT id FROM users WHERE email = $1', [(process.env.DEMO_EMAIL || 'demo@regulai.fr').toLowerCase()])).rows[0].id
    const id = await nouvelleAnalyse(demoId)
    try {
      const h = await request(app).get(`/api/analyses/${id}/assistant`).set(auth(t))
      expect(h.body.reecritures_max).toBe(2)
      await inserer(demoId, id, 'assistant', 'reecriture', 2)
      reponseAssistant = reecriture('Objet : x\n\nTroisième version.')
      expect((await request(app).post(`/api/analyses/${id}/assistant`).set(auth(t)).send({ message: 'Plus court' })).status).toBe(409)
      expect(appelsReverif).toHaveLength(0)
      const ech = (await query('SELECT id FROM assistant_echanges WHERE analyse_id = $1 LIMIT 1', [id])).rows[0].id
      expect((await request(app).post(`/api/analyses/${id}/version-retenue`).set(auth(t)).send({ echange_id: ech })).status).toBe(403)
    } finally {
      await query('DELETE FROM analyses WHERE id = $1', [id])
    }
  })
})

describe('verdict et changements', () => {
  it("une ancienne analyse sans verdict reçoit le verdict de repli", async () => {
    const corriger = await nouvelleAnalyse(idA)
    const rien = await nouvelleAnalyse(idA, { risques: [] })
    const revoir = await nouvelleAnalyse(idA, { corrected_version_possible: false, corrected_text: null })
    const v = async id => (await request(app).get(`/api/analyses/${id}`).set(auth(tokenA))).body.verdict
    expect(await v(corriger)).toBe('corriger')
    expect(await v(rien)).toBe('rien')
    expect(await v(revoir)).toBe('revoir')
    const liste = await request(app).get('/api/analyses').set(auth(tokenA))
    expect(liste.body.find(a => a.id === revoir).verdict).toBe('revoir')
    const tb = await request(app).get('/api/dashboard').set(auth(tokenA))
    expect(tb.body.kpis.revoir_count).toBeGreaterThanOrEqual(1)
    expect(tb.body.kpis.rien_count).toBeGreaterThanOrEqual(1)
  })

  it('POST /analyse calcule et enregistre le verdict et les changements', async () => {
    const changements = [{ avant: 'SOLDES', apres: 'Promotions', pourquoi: 'mot réservé', reference_id: null, source: null }]
    resultatReverif = {
      score: 70, headline: 'h', prompt_version: 'test', corrected_text: CORRIGE, corrected_version_possible: true,
      risks: [{ severity: 'high', title: 'Soldes hors période' }], changements,
      // Un « verdict » écrit par le modèle n'est jamais repris.
      verdict: 'rien',
    }
    const r = await request(app).post('/api/analyse').set(auth(tokenA)).send({ text: ORIGINE, channel: 'email' })
    expect(r.status).toBe(200)
    expect(r.body.verdict).toBe('corriger')
    const l = await query('SELECT verdict, changements_json FROM analyses WHERE id = $1', [r.body.id])
    expect(l.rows[0]).toEqual({ verdict: 'corriger', changements_json: changements })
  })

  it('les changements gardent leur source du référentiel ; un identifiant inconnu est retiré', () => {
    const c = resoudreChangements([
      { avant: 'Soldes', apres: 'Promotions', pourquoi: 'mot réservé', reference_id: 'conso-L121-2' },
      { avant: '', apres: 'Lien de désinscription', pourquoi: 'obligatoire', reference_id: 'article-invente' },
      { avant: 'x', apres: '', pourquoi: 'vide' },
      ...Array.from({ length: 6 }, (_, i) => ({ avant: '', apres: `ajout ${i}`, pourquoi: '' })),
    ])
    expect(c).toHaveLength(5)
    expect(c[0].source).toMatchObject({ reference_id: 'conso-L121-2' })
    expect(c[0].source.citation).toBeTruthy()
    expect(c[1]).toMatchObject({ reference_id: null, source: null })
  })
})
