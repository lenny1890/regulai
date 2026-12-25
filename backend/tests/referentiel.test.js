// Ces tests verrouillent la garantie centrale du produit : le modèle ne peut pas
// inventer une référence juridique. Si l'un d'eux casse, c'est que la garantie
// a sauté — ne pas les contourner, corriger la cause.
import { REFERENTIEL, IDS_VALIDES, idsPourCanal, resoudre } from '../src/services/referentiel.js'
import { computeScore } from '../src/services/score.js'
import { buildSystemPrompt } from '../src/services/prompts.js'

const CANAUX = ['email', 'sms', 'push', 'social', 'influenceur', 'landing', 'publicite', 'formulaire', 'script', 'autre']

describe('référentiel juridique', () => {
  test('chaque entrée porte les champs indispensables à l\'affichage', () => {
    for (const id of IDS_VALIDES) {
      const e = REFERENTIEL[id]
      expect(typeof e.domaine).toBe('string')
      expect(e.domaine.length).toBeGreaterThan(0)
      expect(typeof e.citation).toBe('string')
      expect(e.citation.length).toBeGreaterThan(0)
      expect(typeof e.explication).toBe('string')
      expect(['haute', 'a_verifier']).toContain(e.certitude)
      expect(Array.isArray(e.canaux)).toBe(true)
      expect(e.canaux.length).toBeGreaterThan(0)
      for (const c of e.canaux) expect(CANAUX).toContain(c)
    }
  })

  test('tout identifiant hors catalogue est rejeté', () => {
    const inventés = [
      'conso-L121-14',          // article plausible mais inexistant dans le catalogue
      'rgpd-99',
      'Article L121-1 du Code de la consommation',
      'loi-imaginaire-2027',
      '', null, undefined, 0, {},
    ]
    for (const faux of inventés) expect(resoudre(faux)).toBeNull()
  })

  test('un identifiant valide rend toujours le libellé du référentiel, jamais autre chose', () => {
    for (const id of IDS_VALIDES) {
      const r = resoudre(id)
      expect(r.citation).toBe(REFERENTIEL[id].citation)
      expect(r.domaine).toBe(REFERENTIEL[id].domaine)
      expect(r.source_url).toMatch(/^https:\/\//)
    }
  })

  test('chaque canal dispose de fondements à proposer', () => {
    for (const c of CANAUX) expect(idsPourCanal(c).length).toBeGreaterThan(0)
  })

  test('le prompt ne propose que des identifiants résolvables', () => {
    // Garde-fou anti-dérive : le prompt est généré depuis le référentiel, les
    // deux ne peuvent pas diverger — ce test le vérifie explicitement.
    for (const c of CANAUX) {
      const prompt = buildSystemPrompt(c)
      for (const id of idsPourCanal(c)) expect(prompt).toContain(id)
    }
  })

  test('le prompt interdit explicitement d\'écrire une référence', () => {
    const p = buildSystemPrompt('email')
    expect(p).toContain("TU N'ÉCRIS JAMAIS UNE RÉFÉRENCE LÉGALE")
    expect(p).toContain('NE CALCULE PAS LE SCORE')
  })
})

describe('grille de scoring', () => {
  test('tout domaine du référentiel a un multiplicateur (aucune retombée silencieuse)', () => {
    for (const id of IDS_VALIDES) {
      const { score, warnings } = computeScore([
        { severity: 'medium', domain: REFERENTIEL[id].domaine, title: 't' },
      ])
      expect(warnings).toEqual([])
      expect(score).toBeLessThan(100)
    }
  })

  test('une violation grave sur un domaine contraignant rend le texte non publiable', () => {
    // C'était LE bug : min(round(18*1.3), 20) = 20 => score 80 => « conforme ».
    for (const domaine of ['RGPD', 'Code de la consommation', 'Prospection', 'AMF', 'Santé publique']) {
      const r = computeScore([{ severity: 'high', domain: domaine, title: 't' }])
      expect(r.score).toBeLessThanOrEqual(55)
      expect(r.publiable).toBe(false)
    }
  })

  test("l'ARPP, sans portée contraignante, ne fait jamais basculer un verdict", () => {
    const r = computeScore([{ severity: 'high', domain: 'ARPP', title: 't' }])
    expect(r.publiable).toBe(true)
  })

  test('un risque sans fondement rattaché ne déclenche pas le garde-fou', () => {
    // On ne peut pas affirmer une non-conformité GRAVE sans pouvoir nommer le
    // texte applicable : le plafond à 55 ne doit donc pas tomber. Le risque est
    // néanmoins compté (20 points), il n'est simplement pas traité comme une
    // violation caractérisée. Et un domaine vide est un cas prévu, pas une anomalie.
    const r = computeScore([{ severity: 'high', domain: '', title: 't' }])
    expect(r.score).toBeGreaterThan(55)
    expect(r.warnings).toEqual([])

    // À comparer avec le même risque rattaché à un fondement contraignant :
    const rattache = computeScore([{ severity: 'high', domain: 'RGPD', title: 't' }])
    expect(rattache.score).toBeLessThanOrEqual(55)
  })

  test('un texte structurellement illicite est plafonné quoi qu\'il arrive', () => {
    const r = computeScore([{ severity: 'low', domain: 'ARPP', title: 't' }], {
      correctedVersionPossible: false,
    })
    expect(r.score).toBeLessThanOrEqual(30)
    expect(r.publiable).toBe(false)
    expect(r.bandLabel).toContain('structurellement illicite')
  })

  test('un texte sans risque est publiable', () => {
    const r = computeScore([])
    expect(r.score).toBe(100)
    expect(r.publiable).toBe(true)
  })

  test('les sévérités inconnues sont normalisées et signalées', () => {
    const r = computeScore([{ severity: 'critique', domain: 'RGPD', title: 't' }])
    expect(r.score).toBeLessThanOrEqual(55)   // « critique » doit être traité comme « high »
    const r2 = computeScore([{ severity: 'n_importe_quoi', domain: 'RGPD', title: 't' }])
    expect(r2.warnings.length).toBeGreaterThan(0)
  })

  test('les manquements mineurs ne pèsent pas autant qu\'un manquement grave', () => {
    const sixMineurs = computeScore(Array.from({ length: 6 }, () => ({ severity: 'low', domain: 'RGPD', title: 't' })))
    const unGrave = computeScore([{ severity: 'high', domain: 'RGPD', title: 't' }])
    // C'était inversé avant : 6 broutilles = 70 « non conforme », 1 grave = 80 « conforme ».
    expect(sixMineurs.score).toBeGreaterThan(unGrave.score)
  })
})

describe('interprétation de la réponse du modèle', () => {
  // Bug réel du 09/10/2026 : une réponse coupée à la limite de tokens était lue
  // comme du JSON, et l'utilisateur recevait « réponse non-JSON » au lieu de la cause.
  let interpreterReponse
  beforeAll(async () => { ({ interpreterReponse } = await import('../src/services/analyseClaude.js')) })

  const msg = (texte, stop = 'end_turn') => ({
    stop_reason: stop, usage: { input_tokens: 1, output_tokens: 1 },
    content: [{ type: 'text', text: texte }],
  })

  test('une réponse coupée à la limite est nommée comme telle, sans tenter de la lire', () => {
    expect(() => interpreterReponse(msg('{"score": 0, "headline": "début de phr', 'max_tokens'))).toThrow('ANALYSE_TRONQUEE')
  })
  test('une réponse complète mais invalide est signalée comme illisible', () => {
    expect(() => interpreterReponse(msg('ceci n\'est pas du JSON'))).toThrow('ANALYSE_ILLISIBLE')
  })
  test('une réponse vide est signalée comme illisible', () => {
    expect(() => interpreterReponse(msg(''))).toThrow('ANALYSE_ILLISIBLE')
  })
  test('le bloc markdown ```json qui entoure souvent la réponse est retiré', () => {
    expect(interpreterReponse(msg('```json\n{"score": 0}\n```'))).toEqual({ score: 0 })
  })
  test('les refus du fournisseur sont classés à part des erreurs de texte', async () => {
    const { classerErreurFournisseur } = await import('../src/services/analyseClaude.js')
    expect(classerErreurFournisseur({ status: 400, error: { error: { message: 'Your credit balance is too low to access the Anthropic API.' } } })).toBe('ML_INDISPONIBLE')
    expect(classerErreurFournisseur({ status: 401, message: 'invalid x-api-key' })).toBe('ML_INDISPONIBLE')
    expect(classerErreurFournisseur({ status: 529, message: 'Overloaded' })).toBe('ML_SATURE')
    expect(classerErreurFournisseur({ status: 429 })).toBe('ML_SATURE')
    expect(classerErreurFournisseur({ status: 400, message: 'max_tokens: invalid' })).toBeNull()
  })
  test('un JSON valide qui n\'est pas un objet est signalé comme illisible', () => {
    for (const t of ['[1, 2]', '42', 'null', '"texte"']) {
      expect(() => interpreterReponse(msg(t))).toThrow('ANALYSE_ILLISIBLE')
    }
  })
})
