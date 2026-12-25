// Traduction des sigles juridiques en langage courant.
//
// Une PME ne sait pas ce qu'est la « LCEN » ou l'« ARPP ». Partout où un sigle
// est affiché, on montre d'abord la formulation claire et on garde le sigle en
// second plan : il reste utile pour l'avocat ou l'agence qui recevra le rapport.

export const DOMAINES = {
  'RGPD': {
    clair: 'Protection des données personnelles',
    aide: "Règlement européen qui encadre la façon dont vous collectez et utilisez les données de vos clients et prospects.",
  },
  'CNIL': {
    clair: 'Règles de la CNIL',
    aide: "Position de l'autorité française des données personnelles : consentement, prospection, conservation des fichiers.",
  },
  'Code de la consommation': {
    clair: 'Protection du consommateur',
    aide: "Interdit les pratiques trompeuses : promesse non tenue, prix de référence fictif, urgence artificielle.",
  },
  'LCEN': {
    clair: 'Publicité par e-mail et SMS',
    aide: "Loi qui impose d'identifier l'expéditeur et de permettre au destinataire de se désinscrire à tout moment.",
  },
  'ARPP': {
    clair: 'Règles de la publicité',
    aide: "Règles déontologiques de la profession publicitaire en France : loyauté, transparence, mentions obligatoires.",
  },
  'AMF': {
    clair: 'Publicité des produits financiers',
    aide: "Règles du régulateur boursier, applicables dès qu'un placement, un rendement ou une performance est évoqué.",
  },
  'Prospection': {
    clair: 'Prospection par e-mail et SMS',
    aide: "Règles de l'accord préalable : vous ne pouvez pas écrire à un particulier qui ne vous a rien demandé, sauf s'il est déjà client pour un produit comparable.",
  },
  'Santé publique': {
    clair: 'Alcool, tabac, allégations de santé',
    aide: "Secteurs très encadrés : la publicité pour l'alcool doit rester strictement factuelle, celle du tabac est interdite, et une promesse de santé suppose une autorisation.",
  },
  'Environnement': {
    clair: 'Allégations écologiques',
    aide: "Dire qu'un produit est « neutre en carbone » ou « zéro impact » suppose de pouvoir le justifier publiquement.",
  },
  'Réglementation UE': {
    clair: 'Réglementation européenne',
    aide: "Textes européens applicables à votre message : allégations de santé, services numériques, pratiques commerciales.",
  },
}

// Phrase unique qui résume la couverture, pour les endroits où l'on ne peut pas
// détailler les sept domaines.
export const COUVERTURE_EN_CLAIR =
  "Protection des données, publicité par e-mail et SMS, loyauté des promesses commerciales et règles de la publicité."

export function domaineClair(domaine) {
  return DOMAINES[domaine]?.clair ?? domaine
}

export function domaineAide(domaine) {
  return DOMAINES[domaine]?.aide ?? ''
}

// ── Verdict ────────────────────────────────────────────────────────────────────
// On n'écrit plus « conforme » : à partir d'un texte isolé, l'outil ne peut pas
// garantir la conformité d'une campagne (il ignore l'origine du fichier, le
// consentement, le statut B2B/B2C...). On parle donc de niveau de risque.
// Quand le serveur fournit `band_label`, c'est lui qui fait foi.
export function niveauDeRisque(score) {
  // Ces seuils DOIVENT rester identiques à ceux de backend/src/services/score.js.
  // L'historique et le tableau de bord ne stockent que le score, pas le verdict :
  // c'est donc ce repli qui s'affiche, et une dérive ici ferait dire deux choses
  // différentes à l'outil pour une même analyse.
  if (score >= 85) return { cle: 'publiable',     label: 'Publiable',           labelLong: 'Publiable sous réserve des vérifications indiquées' }
  if (score >= 70) return { cle: 'corrections',   label: 'À corriger',          labelLong: 'Corrections requises — risque modéré' }
  if (score >= 40) return { cle: 'risque_eleve',  label: 'Risque élevé',        labelLong: 'Risque élevé — corrections obligatoires avant diffusion' }
  return                  { cle: 'ne_pas_publier', label: 'Ne pas publier',     labelLong: "Ne pas publier en l'état — non-conformités nombreuses ou graves" }
}

export function libelleVerdict(score, bandLabel) {
  const libelle = (bandLabel ?? '').toString().trim()
  return libelle || niveauDeRisque(score).label
}

// ── Verdict en trois états (cahier des charges du 18/11/2026) ───────────────────
// Il remplace le score à l'affichage, partout. Le serveur le calcule et le stocke
// (colonne analyses.verdict) ; les lignes plus anciennes n'en ont pas, d'où ce repli.
// Le serveur l'importe aussi : une seule règle pour l'écran, les listes et les rapports.
export const VERDICTS = {
  revoir:   { cle: 'revoir',   label: 'À revoir avec le client',  ordre: 0 },
  corriger: { cle: 'corriger', label: 'À corriger avant l’envoi', ordre: 1 },
  rien:     { cle: 'rien',     label: 'Rien à corriger',          ordre: 2 },
}

function listeJson(v) {
  if (Array.isArray(v)) return v
  if (typeof v === 'string') {
    try { const l = JSON.parse(v); return Array.isArray(l) ? l : [] } catch { return [] }
  }
  return []
}

/** Verdict d'une analyse (forme de l'API ou ligne stockée) : 'revoir' | 'corriger' | 'rien'. */
export function verdictDe(analyse) {
  if (VERDICTS[analyse?.verdict]) return analyse.verdict
  if (analyse?.corrected_version_possible === false) return 'revoir'
  const risques = listeJson(analyse?.risks ?? analyse?.risks_json)
  return risques.length === 0 ? 'rien' : 'corriger'
}

export function libelleDuVerdict(analyse) {
  return VERDICTS[verdictDe(analyse)].label
}

/** Sous-titre du verdict ; `n` est le nombre de modifications faites dans la version corrigée. */
export function sousTitreVerdict(verdict, n = 0) {
  if (verdict === 'revoir') return 'Aucune réécriture ne suffit : c’est l’offre qui doit changer'
  if (verdict === 'rien') return 'Aucun point relevé dans le texte. Faites confirmer les questions ci-dessous avant l’envoi.'
  if (n > 0) return `${n} modification${n > 1 ? 's' : ''}, déjà faite${n > 1 ? 's' : ''} dans la version corrigée`
  return 'Les points relevés sont corrigés dans la version ci-dessous'
}

// ── Certitude d'un risque ──────────────────────────────────────────────────────
// `haute` : rien à signaler. Les deux autres cas sont indiqués discrètement —
// le problème reste réel, c'est son rattachement à un texte de loi qui est
// incertain. Pas de bandeau alarmant.
export const CERTITUDES = {
  a_verifier: {
    mention: 'Référence à confirmer',
    aide: "Le problème est identifié, mais la référence légale citée demande une vérification.",
  },
  sans_fondement: {
    mention: 'Sans référence légale rattachée',
    aide: "Point de vigilance signalé par le moteur, qu'il n'a pas pu rattacher à un texte précis.",
  },
}

export function certitudeMention(certitude) {
  return CERTITUDES[certitude] ?? null
}

// ── Liens de source ────────────────────────────────────────────────────────────
// `source_url` est aujourd'hui fabriqué côté serveur depuis le référentiel et vaut
// toujours une URL https vers Légifrance, EUR-Lex ou l'ARPP. Le contrôle ci-dessous
// n'est donc pas une correction : c'est une ceinture, pour que le jour où une URL
// viendrait d'ailleurs (du modèle, d'un import, d'une ligne ancienne en base), un
// schéma javascript: ou data: ne puisse pas se retrouver dans un href.
const SCHEMAS_AUTORISES = ['https:', 'http:']

export function lienSourceSur(url) {
  if (!url) return null
  try {
    const u = new URL(url)
    return SCHEMAS_AUTORISES.includes(u.protocol) ? u.href : null
  } catch {
    return null
  }
}
