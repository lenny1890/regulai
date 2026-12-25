// Dossier de diligence (idée A2). Trois familles de tests :
// 1. l'évaluation, pure et déterministe ;
// 2. le cloisonnement entre comptes et les validations de l'API ;
// 3. les formulations interdites par l'analyse juridique, cherchées dans le code.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import request from 'supertest'
import { app } from '../src/server.js'
import { query } from '../src/db.js'
import { SEGMENTS, evaluerDiligence, validerReponses } from '../src/services/grilleDiligence.js'
import { resoudre } from '../src/services/referentiel.js'

const tout = (segment, statut) =>
  Object.fromEntries(SEGMENTS[segment].pieces.map(p => [p.id, { statut, ou: '' }]))

describe('évaluation du dossier', () => {
  test('chaque pièce de la grille renvoie à un fondement du référentiel', () => {
    for (const seg of Object.values(SEGMENTS)) {
      for (const p of seg.pieces) expect(resoudre(p.fondement)).not.toBeNull()
    }
  })

  test('toutes les pièces fournies : complet, sans alerte', () => {
    const e = evaluerDiligence('b2c', tout('b2c', 'fourni'))
    expect(e.statut).toBe('complet')
    expect(e.alertes).toEqual([])
    expect(e.libelle_statut).not.toMatch(/conforme/i)
  })

  test('une pièce essentielle manquante : incomplet, avec une alerte nommant la pièce', () => {
    const r = tout('b2c', 'fourni'); r.horodatage = { statut: 'manquant', ou: '' }
    const e = evaluerDiligence('b2c', r)
    expect(e.statut).toBe('incomplet')
    expect(e.alertes.map(a => a.piece)).toEqual(['horodatage'])
  })

  test('une pièce secondaire manquante : incomplet, mais pas d’alerte', () => {
    const r = tout('b2c', 'fourni'); r.information = { statut: 'manquant', ou: '' }
    const e = evaluerDiligence('b2c', r)
    expect(e.statut).toBe('incomplet')
    expect(e.alertes).toEqual([])
  })

  test('une pièce non renseignée : à compléter', () => {
    const r = tout('b2b', 'fourni'); delete r.source
    expect(evaluerDiligence('b2b', r).statut).toBe('a_completer')
  })

  test('une pièce sans objet sort du décompte', () => {
    const r = tout('client_existant', 'fourni'); r.conservation = { statut: 'sans_objet', ou: '' }
    const e = evaluerDiligence('client_existant', r)
    expect(e.statut).toBe('complet')
    expect(e.nb_pieces).toBe(SEGMENTS.client_existant.pieces.length - 1)
  })

  test('une case précochée dans le formulaire rattaché devient un signal, même si tout est fourni', () => {
    const risques = [{ reference_id: 'cjue-planet49', severity: 'high', title: 'Case cochée par défaut' }]
    const e = evaluerDiligence('b2c', tout('b2c', 'fourni'), risques)
    expect(e.statut).toBe('complet')
    expect(e.alertes).toHaveLength(1)
    // « Complet » ne doit pas rassurer à tort.
    expect(e.libelle_statut).toMatch(/signaux d.alerte/)
  })

  test('les analyses anciennes, sans identifiant, sont rattachées par leur citation', () => {
    const risques = [{ article: resoudre('rgpd-7-4').citation, severity: 'high', title: 'Participation conditionnée' }]
    expect(evaluerDiligence('b2c', tout('b2c', 'fourni'), risques).alertes).toHaveLength(1)
  })

  test('un signal de gravité moyenne ou sans rapport avec la validité ne déclenche rien', () => {
    const risques = [
      { reference_id: 'cjue-planet49', severity: 'medium', title: 'x' },
      { reference_id: 'rgpd-13', severity: 'high', title: 'y' },
    ]
    expect(evaluerDiligence('b2c', tout('b2c', 'fourni'), risques).alertes).toEqual([])
  })
})

describe('segment démarchage téléphonique', () => {
  test('un formulaire qui fusionne l’accord aux appels déclenche une alerte', () => {
    const risques = [{ reference_id: 'conso-L223-1', severity: 'high', title: 'Accord aux appels fusionné avec les CGU' }]
    const e = evaluerDiligence('telephone', tout('telephone', 'fourni'), risques)
    expect(e.statut).toBe('complet')
    expect(e.alertes.some(a => a.type === 'formulaire')).toBe(true)
  })
  test('un accord de plus d’un an non vérifié est une pièce essentielle manquante', () => {
    const r = tout('telephone', 'fourni'); r.moins_un_an = { statut: 'manquant' }
    const e = evaluerDiligence('telephone', r, null)
    expect(e.statut).toBe('incomplet')
    expect(e.alertes.some(a => a.piece === 'moins_un_an')).toBe(true)
  })
  test('le fournisseur de leads peut être sans objet, le secteur non', () => {
    expect(validerReponses('telephone', { fournisseur: { statut: 'sans_objet' } }).erreur).toBeFalsy()
    expect(validerReponses('telephone', { secteur: { statut: 'sans_objet' } }).erreur).toBeTruthy()
  })
})

describe('validation des réponses', () => {
  test('refuse un segment, une pièce ou un statut inconnus', () => {
    expect(validerReponses('inconnu', {}).erreur).toBeTruthy()
    expect(validerReponses('b2c', { vente: { statut: 'fourni' } }).erreur).toBeTruthy()  // pièce d'un autre segment
    expect(validerReponses('b2c', { source: { statut: 'valide' } }).erreur).toBeTruthy()
    expect(validerReponses('b2c', []).erreur).toBeTruthy()
  })

  test("refuse qu'une pièce essentielle soit déclarée sans objet", () => {
    expect(validerReponses('b2c', { horodatage: { statut: 'sans_objet' } }).erreur).toBeTruthy()
    expect(validerReponses('b2c', { information: { statut: 'sans_objet' } }).erreur).toBeUndefined()
  })

  test("nettoie l'emplacement de la pièce : caractères de contrôle retirés, 300 caractères au plus", () => {
    const v = validerReponses('b2c', { source: { statut: 'fourni', ou: 'drive\u0000/' + 'x'.repeat(400) } })
    expect(v.reponses.source.ou).not.toContain('\u0000')
    expect(v.reponses.source.ou.length).toBeLessThanOrEqual(300)
  })
})

describe('API du dossier de diligence', () => {
  const A = 'test_diligence_a@regulai.test'
  const B = 'test_diligence_b@regulai.test'
  let tokenA, idA, campagneA, formulaireA, campagneB, formulaireB

  async function compte(email) {
    await query('DELETE FROM users WHERE email = $1', [email])
    const r = await request(app).post('/api/auth/register').send({ email, password: 'password123' })
    const u = await query('SELECT id FROM users WHERE email = $1', [email])
    return { token: r.body.accessToken, id: u.rows[0].id }
  }
  // Analyses insérées directement : aucun appel au modèle, aucun coût.
  async function analyse(userId, channel, risques = []) {
    const r = await query(
      `INSERT INTO analyses (user_id, channel, input_text, score, risks_json)
       VALUES ($1, $2, 'texte de test', 50, $3) RETURNING id`,
      [userId, channel, JSON.stringify(risques)]
    )
    return r.rows[0].id
  }

  beforeAll(async () => {
    const a = await compte(A); tokenA = a.token; idA = a.id
    const b = await compte(B)
    campagneA = await analyse(idA, 'email')
    formulaireA = await analyse(idA, 'formulaire', [{ reference_id: 'cjue-planet49', severity: 'high', title: 'Case précochée' }])
    campagneB = await analyse(b.id, 'email')
    formulaireB = await analyse(b.id, 'formulaire')
  })

  afterAll(async () => {
    await query('DELETE FROM users WHERE email = ANY($1)', [[A, B]])
    // pool.end() est géré par setup.test.js, dernier fichier exécuté.
  })

  const put = (id, corps) => request(app).put(`/api/analyses/${id}/diligence`).set('Authorization', `Bearer ${tokenA}`).send(corps)

  it('constitue un dossier, rattache le formulaire, et en tire un signal', async () => {
    const r = await put(campagneA, { segment: 'b2c', reponses: tout('b2c', 'fourni'), formulaire_analyse_id: formulaireA })
    expect(r.status).toBe(200)
    expect(r.body.diligence.grille_version).toBeTruthy()
    expect(r.body.evaluation.statut).toBe('complet')
    expect(r.body.evaluation.alertes).toHaveLength(1)
    expect(r.body.formulaire.id).toBe(formulaireA)
  })

  it("ne lit ni ne modifie le dossier de l'analyse d'un autre compte", async () => {
    const g = await request(app).get(`/api/analyses/${campagneB}/diligence`).set('Authorization', `Bearer ${tokenA}`)
    expect(g.status).toBe(404)
    expect((await put(campagneB, { segment: 'b2b', reponses: {} })).status).toBe(404)
    const n = await query('SELECT COUNT(*)::int AS n FROM diligences WHERE analyse_id = $1', [campagneB])
    expect(n.rows[0].n).toBe(0)
  })

  it("refuse de rattacher le formulaire d'un autre compte", async () => {
    expect((await put(campagneA, { segment: 'b2c', reponses: {}, formulaire_analyse_id: formulaireB })).status).toBe(404)
  })

  it("refuse de rattacher comme formulaire une analyse qui n'en est pas une", async () => {
    expect((await put(campagneA, { segment: 'b2c', reponses: {}, formulaire_analyse_id: campagneA })).status).toBe(404)
  })

  it('refuse de constituer un dossier sur un formulaire (une pièce, pas une campagne)', async () => {
    expect((await put(formulaireA, { segment: 'b2c', reponses: {} })).status).toBe(400)
  })

  it('rejette les identifiants mal formés et les réponses invalides', async () => {
    expect((await put('pas-un-uuid', { segment: 'b2c', reponses: {} })).status).toBe(400)
    expect((await put(campagneA, { segment: 'b2c', reponses: {}, formulaire_analyse_id: "1' OR 1=1" })).status).toBe(400)
    expect((await put(campagneA, { segment: 'b2c', reponses: { horodatage: { statut: 'sans_objet' } } })).status).toBe(400)
  })

  it("enregistre l'alerte au client puis sa décision", async () => {
    const al = await request(app).post(`/api/analyses/${campagneA}/diligence/alerte`).set('Authorization', `Bearer ${tokenA}`)
    expect(al.status).toBe(200)
    expect(al.body.diligence.alerte_envoyee_le).toBeTruthy()
    const mauvaise = await request(app).post(`/api/analyses/${campagneA}/diligence/decision`)
      .set('Authorization', `Bearer ${tokenA}`).send({ decision: 'valide' })
    expect(mauvaise.status).toBe(400)
    const d = await request(app).post(`/api/analyses/${campagneA}/diligence/decision`)
      .set('Authorization', `Bearer ${tokenA}`).send({ decision: 'envoi_suspendu', note: 'En attente du journal Brevo' })
    expect(d.status).toBe(200)
    expect(d.body.diligence.decision).toBe('envoi_suspendu')
  })

  it('enregistre un dossier de démarchage téléphonique (segment ajouté par la migration 008)', async () => {
    const appel = await analyse(idA, 'script')
    const r = await put(appel, { segment: 'telephone', reponses: tout('telephone', 'fourni') })
    expect(r.status).toBe(200)
    expect(r.body.diligence.segment).toBe('telephone')
  })

  it("refuse d'enregistrer une alerte avant que le dossier existe", async () => {
    const autre = await analyse(idA, 'sms')
    const r = await request(app).post(`/api/analyses/${autre}/diligence/alerte`).set('Authorization', `Bearer ${tokenA}`)
    expect(r.status).toBe(409)
  })

  it("évalue un dossier sans l'enregistrer (parcours du compte de démonstration)", async () => {
    const autre = await analyse(idA, 'sms')
    const r = await request(app).post('/api/diligence/evaluer').set('Authorization', `Bearer ${tokenA}`)
      .send({ segment: 'b2c', reponses: {}, formulaire_analyse_id: formulaireA })
    expect(r.status).toBe(200)
    expect(r.body.evaluation.statut).toBe('a_completer')
    expect(r.body.evaluation.alertes.length).toBeGreaterThan(0)
    const lu = await query('SELECT COUNT(*)::int AS n FROM diligences WHERE analyse_id = $1', [autre])
    expect(lu.rows[0].n).toBe(0)
  })

  it("n'évalue pas avec le formulaire d'un autre compte", async () => {
    const r = await request(app).post('/api/diligence/evaluer').set('Authorization', `Bearer ${tokenA}`)
      .send({ segment: 'b2c', reponses: {}, formulaire_analyse_id: formulaireB })
    expect(r.status).toBe(404)
  })

  it("refuse toute écriture de dossier depuis le compte de démonstration partagé", async () => {
    const demo = await request(app).post('/api/auth/demo')
    if (demo.status !== 200) return  // pas de compte de démo dans cette base
    const t = demo.body.accessToken
    const u = await query("SELECT id FROM users WHERE email = $1", [process.env.DEMO_EMAIL || 'demo@regulai.fr'])
    const camp = await analyse(u.rows[0].id, 'email')
    try {
      const corps = { segment: 'b2b', reponses: {} }
      expect((await request(app).put(`/api/analyses/${camp}/diligence`).set('Authorization', `Bearer ${t}`).send(corps)).status).toBe(403)
      expect((await request(app).post(`/api/analyses/${camp}/diligence/alerte`).set('Authorization', `Bearer ${t}`)).status).toBe(403)
      expect((await request(app).post(`/api/analyses/${camp}/diligence/decision`).set('Authorization', `Bearer ${t}`).send({ decision: 'envoi_suspendu' })).status).toBe(403)
      expect((await request(app).post('/api/diligence/evaluer').set('Authorization', `Bearer ${t}`).send(corps)).status).toBe(200)
    } finally {
      await query('DELETE FROM analyses WHERE id = $1', [camp])
    }
  })
})

describe('formulations interdites par l’analyse juridique', () => {
  // le produit contrôle la complétude d'un dossier, il
  // n'atteste jamais qu'un consentement est valide. Ces mots promettraient le contraire.
  const INTERDITES = [
    /consentement (validé|certifié|garanti)/i, /fichier conforme/i, /conforme (au )?rgpd/i,
    /conforme (à la )?cnil/i, /validé par la cnil/i, /vous êtes couverts?/i, /zéro risque/i,
    /certificat de conformité/i,
  ]
  const racine = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
  const fichiers = [
    'backend/src/services/grilleDiligence.js',
    'backend/src/routes/diligence.js',
    'frontend/src/pages/Diligence.jsx',
    'frontend/src/pages/Campagne.jsx',
    'frontend/src/pages/Legal.jsx',
    'frontend/src/pages/Landing.jsx',
    'frontend/src/pages/Pricing.jsx',
    'frontend/src/lib/exemples.js',
    'frontend/src/lib/generatePDF.js',
    // Écran de résultat et assistant (cahier des charges du 18/11/2026)
    'frontend/src/pages/Analyse.jsx',
    'frontend/src/components/Assistant.jsx',
    'frontend/src/components/VerdictBadge.jsx',
    'frontend/src/lib/resultat.js',
    'frontend/src/lib/glossaire.js',
    'backend/src/routes/assistant.js',
    'backend/src/services/prompts.js',
  ]
  test.each(fichiers)('%s', (f) => {
    const p = path.join(racine, f)
    if (!fs.existsSync(p)) return
    // Les commentaires peuvent citer ces formulations pour les interdire : on ne
    // contrôle que le texte affiché ou imprimé, hors lignes de commentaire.
    const code = fs.readFileSync(p, 'utf8').split('\n').filter(l => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n')
    for (const motif of INTERDITES) expect(code).not.toMatch(motif)
  })
})
