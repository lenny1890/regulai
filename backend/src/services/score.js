// Grille de scoring déterministe — source de vérité du verdict rendu à l'utilisateur.
//
// Historique : portée depuis ml-service/claude_client.py, puis recalibrée le 16/09/2026
// après l'audit juridique (docs/audits/2026-09-15-audit-juridique-moteur.md).
//
// L'ANCIENNE GRILLE ÉTAIT CASSÉE : avec high=18 et un plafond de 20 points par
// violation, `min(round(18 * 1.3), 20)` valait 20, donc une violation grave isolée
// donnait 80 — soit très exactement le seuil de conformité. Toute violation « high »
// unique, y compris RGPD, était affichée « conforme », pendant que six broutilles
// « low » (6 × 5 = 30 points) donnaient 70, donc « non conforme ». L'inverse du bon sens.
// Le plafond neutralisait en outre les multiplicateurs de domaine sur les « high »,
// qui ne jouaient donc plus que sur les violations mineures.

// high = 20 et non 30 : le garde-fou HIGH_GATE_CAP garantit déjà qu'une violation
// grave isolée plafonne le score à 55. Mettre 30 en plus faisait double emploi et
// écrasait à 0 tout texte comptant trois manquements graves, ce qui supprimait
// toute granularité entre « sérieusement non conforme » et « catastrophique ».
const SEVERITY_POINTS = { high: 20, medium: 10, low: 4 }

// Synonymes que le modèle produit malgré la consigne du prompt. Sans cette table,
// ils retombaient silencieusement sur une valeur par défaut hors barème.
const SEVERITY_ALIASES = {
  critical: 'high', critique: 'high', grave: 'high', élevé: 'high', eleve: 'high',
  moyen: 'medium', moderate: 'medium', modéré: 'medium', modere: 'medium',
  faible: 'low', minor: 'low', mineur: 'low',
}

// Pondération par domaine. Les libellés doivent correspondre EXACTEMENT à ceux que
// le system prompt demande à Claude de produire (cf. prompts.js) — sinon on retombe
// sur 1.0 sans que rien ne le signale.
const DOMAIN_MULTIPLIER = {
  // Les libellés viennent désormais du référentiel (referentiel.js), pas du
  // modèle : un domaine inconnu ne peut donc plus apparaître par faute de frappe.
  // Jusqu'à 100 000 € et retrait de campagne (alcool, tabac, allégations santé).
  'santé publique': 1.4,
  // Commission des sanctions, plafonds très élevés.
  'amf': 1.4,
  // Deux ans d'emprisonnement et jusqu'à 10 % du CA (art. L132-2).
  'code de la consommation': 1.3,
  // Code de la consommation lui aussi, sanctions publiées depuis le 11 août 2026.
  'démarchage téléphonique': 1.3,
  // Usage du mot « soldes » (L310-3) : amende pénale, contrôles renforcés en période de promotion.
  'code de commerce': 1.2,
  'réglementation ue': 1.2,
  // L34-5 CPCE et cookies : le fondement n°1 du domaine, sanctionné par la CNIL.
  'prospection': 1.2,
  'environnement': 1.2,
  'rgpd': 1.15,
  'cnil': 1.15,
  'lcen': 1.0,
  // Autorégulation professionnelle privée, sans portée juridique contraignante.
  'arpp': 0.5,
}

// Domaines sans portée juridique contraignante : ils peuvent faire baisser le score,
// mais ne doivent JAMAIS à eux seuls rendre un texte non publiable. Un manquement à
// une recommandation ARPP expose à un refus de diffusion ou à une décision du Jury
// de déontologie publicitaire — pas à une sanction juridique.
const DOMAINES_NON_CONTRAIGNANTS = new Set(['arpp'])

// Un risque signalé sans fondement rattaché (le modèle a vu un problème mais
// aucun identifiant du référentiel ne correspondait) est compté dans le score,
// mais ne déclenche pas le garde-fou : affirmer une non-conformité grave sans
// pouvoir nommer le texte applicable, c'est précisément ce qu'on refuse de faire.
function estContraignant(domaine) {
  const d = (domaine || '').toString().trim().toLowerCase()
  return d !== '' && !DOMAINES_NON_CONTRAIGNANTS.has(d)
}

const MAX_DEDUCTION_PER_VIOLATION = 45  // ne doit plus écraser les multiplicateurs
const HIGH_GATE_CAP = 55                // >= 1 violation grave => non publiable
const UNFIXABLE_CAP = 30                // structurellement illégal => non publiable
const LOW_DECAY_AFTER = 3               // les « low » au-delà du 3e comptent moitié
const LOW_DECAY_FACTOR = 0.5

const BANDS = [
  { min: 85, key: 'publiable',       label: 'Publiable sous réserve des vérifications indiquées' },
  { min: 70, key: 'corrections',     label: 'Corrections requises — risque modéré' },
  { min: 40, key: 'risque_eleve',    label: 'Risque élevé — corrections obligatoires avant diffusion' },
  { min: 0,  key: 'ne_pas_publier',  label: 'Ne pas publier en l\'état — non-conformités nombreuses ou graves' },
]

function normaliseSeverity(raw) {
  const s = (raw || 'medium').toString().trim().toLowerCase()
  if (s in SEVERITY_POINTS) return { severity: s, unknown: false }
  if (s in SEVERITY_ALIASES) return { severity: SEVERITY_ALIASES[s], unknown: false }
  // Défaut volontairement « medium » (12) et non une valeur hors barème.
  return { severity: 'medium', unknown: true }
}

/**
 * Calcule le score de conformité (0-100) à partir des violations identifiées.
 *
 * @param {Array} risks - violations retournées par Claude
 * @param {object} [opts]
 * @param {boolean} [opts.correctedVersionPossible=true] - false si le texte est
 *   structurellement illégal (allégations de gains garantis, etc.) : le score est
 *   alors plafonné, car aucune correction rédactionnelle ne le rendra publiable.
 * @returns {{score, band, bandLabel, publiable, breakdown, warnings}}
 */
export function computeScore(risks, opts = {}) {
  const { correctedVersionPossible = true } = opts
  const warnings = []
  const deductions = []
  let lowSeen = 0
  let hasHigh = false

  for (const risk of risks ?? []) {
    const { severity, unknown: severityUnknown } = normaliseSeverity(risk?.severity)
    if (severityUnknown) {
      warnings.push(`Sévérité inconnue « ${risk?.severity} » — traitée comme « medium »`)
    }
    // Le garde-fou ne se déclenche que sur un domaine juridiquement contraignant.
    if (severity === 'high' && estContraignant(risk?.domain)) {
      hasHigh = true
    }

    const rawDomain = (risk?.domain || '').toString().trim()
    const domain = rawDomain.toLowerCase()
    let multiplier = DOMAIN_MULTIPLIER[domain]
    if (multiplier === undefined) {
      multiplier = 1.0
      // Un domaine vide correspond à un risque sans fondement rattaché, c'est
      // un cas prévu. Un domaine non vide et inconnu est en revanche une anomalie :
      // silencieuse auparavant, la grille se dégradait sans que personne ne le voie.
      if (domain !== '') {
        warnings.push(`Domaine non répertorié « ${rawDomain} » — multiplicateur 1.0 appliqué`)
      }
    }

    // Amortissement des « low » : six manquements mineurs ne valent pas
    // un mensonge sur le prix.
    let decay = 1
    if (severity === 'low') {
      lowSeen += 1
      if (lowSeen > LOW_DECAY_AFTER) decay = LOW_DECAY_FACTOR
    }

    const points = -Math.min(
      Math.round(SEVERITY_POINTS[severity] * multiplier * decay),
      MAX_DEDUCTION_PER_VIOLATION
    )
    deductions.push({ domain: rawDomain, severity, points, title: risk?.title ?? '' })
  }

  const totalDeducted = deductions.reduce((sum, d) => sum + d.points, 0)
  let score = Math.max(0, 100 + totalDeducted)

  // Garde-fous : une seule violation grave suffit à rendre un texte non publiable,
  // quel que soit le reste. C'était le défaut central de l'ancienne grille.
  const caps = []
  if (hasHigh && score > HIGH_GATE_CAP) {
    caps.push({ raison: 'au moins une violation grave sur un domaine contraignant', plafond: HIGH_GATE_CAP })
    score = HIGH_GATE_CAP
  }
  if (correctedVersionPossible === false && score > UNFIXABLE_CAP) {
    caps.push({ raison: 'texte structurellement illégal', plafond: UNFIXABLE_CAP })
    score = UNFIXABLE_CAP
  }

  let band = BANDS.find(b => score >= b.min)
  if (correctedVersionPossible === false) {
    band = { key: 'structurel', label: 'Ne pas publier — le texte est structurellement illicite' }
  }

  return {
    score,
    band: band.key,
    bandLabel: band.label,
    // On ne dit plus « conforme » : à partir d'un texte isolé analysé
    // automatiquement, c'est une garantie que le produit ne peut pas tenir.
    publiable: band.key === 'publiable',
    breakdown: { base: 100, deductions, total_deducted: totalDeducted, caps },
    warnings,
  }
}
