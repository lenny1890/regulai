// Fonctions pures de l'écran de résultat (cahier des charges du 18/11/2026, § 4).
import { computeWordDiff } from './diff'

const OBJET = /^\s*objet\s*:\s*/i

/**
 * Sépare l'objet du corps d'un email : le texte corrigé commence souvent par
 * « Objet : … ». Sans cette première ligne, `objet` vaut null.
 */
export function separerObjet(texte) {
  const t = String(texte ?? '')
  const fin = t.indexOf('\n')
  const premiere = fin === -1 ? t : t.slice(0, fin)
  if (!OBJET.test(premiere)) return { objet: null, corps: t }
  return { objet: premiere.replace(OBJET, '').trim(), corps: fin === -1 ? '' : t.slice(fin + 1).replace(/^\s*\n/, '') }
}

/**
 * Passages modifiés d'un texte, repérés par le `apres` de chaque changement.
 * Renvoie des segments { texte, change, avant }, ou null si aucun passage n'est trouvé
 * (l'écran se rabat alors sur le diff mot à mot).
 */
export function segmentsParChangements(texte, changements) {
  const plages = []
  for (const c of Array.isArray(changements) ? changements : []) {
    const apres = typeof c?.apres === 'string' ? c.apres : ''
    if (!apres.trim()) continue
    let debut = texte.indexOf(apres)
    // Deux changements ne se chevauchent jamais : on cherche l'occurrence suivante.
    while (debut !== -1 && plages.some(p => debut < p.fin && debut + apres.length > p.debut)) {
      debut = texte.indexOf(apres, debut + 1)
    }
    if (debut !== -1) plages.push({ debut, fin: debut + apres.length, avant: c.avant ?? '' })
  }
  if (plages.length === 0) return null
  plages.sort((a, b) => a.debut - b.debut)
  const segments = []
  let i = 0
  for (const p of plages) {
    if (p.debut > i) segments.push({ texte: texte.slice(i, p.debut), change: false })
    segments.push({ texte: texte.slice(p.debut, p.fin), change: true, avant: p.avant })
    i = p.fin
  }
  if (i < texte.length) segments.push({ texte: texte.slice(i), change: false })
  return segments
}

/** Mêmes segments, déduits du diff mot à mot entre le texte d'origine et le texte corrigé. */
export function segmentsParDiff(original, corrige) {
  const diff = computeWordDiff(String(original ?? ''), String(corrige ?? ''))
  const segments = []
  for (let k = 0; k < diff.length; k++) {
    const d = diff[k]
    if (d.type === 'equal') segments.push({ texte: d.text, change: false })
    else if (d.type === 'insert') segments.push({ texte: d.text, change: true, avant: '' })
    else if (diff[k + 1]?.type === 'insert') {
      segments.push({ texte: diff[k + 1].text, change: true, avant: d.text })
      k++
    } else {
      // Passage supprimé sans remplacement : rien à afficher dans le texte corrigé,
      // sauf quand l'utilisateur demande à voir le texte d'origine.
      segments.push({ texte: '', change: true, avant: d.text })
    }
  }
  return segments
}

export function compteurSms(texte) {
  const n = String(texte ?? '').length
  return { caracteres: n, sms: Math.max(1, Math.ceil(n / 160)) }
}

/** Champs à compléter laissés entre crochets dans une version : [numéro STOP]… */
export function champsACompleter(texte) {
  return [...new Set(String(texte ?? '').match(/\[[^\]\n]{1,80}\]/g) ?? [])]
}

const libelleQuestion = q => (typeof q === 'string' ? q : (q?.question ?? q?.label ?? ''))

export function libellesQuestions(verifications) {
  return (Array.isArray(verifications) ? verifications : []).map(libelleQuestion).filter(Boolean)
}

/** Message prêt à envoyer au client, avec les questions que le texte ne permet pas de trancher. */
export function messageQuestions(questions) {
  return `Avant l’envoi de la campagne, pouvez-vous nous confirmer :\n${questions.map(q => `- ${q}`).join('\n')}`
}

/** Message au client quand aucune réécriture ne suffit : ce qui doit changer, puis les questions. */
export function messageClientRevoir(raisons, questions) {
  const parties = []
  if (raisons.length) parties.push(`Avant l’envoi de la campagne, l’offre doit être revue avec vous :\n${raisons.map(r => `- ${r}`).join('\n')}`)
  if (questions.length) parties.push(parties.length ? `Pouvez-vous aussi nous confirmer :\n${questions.map(q => `- ${q}`).join('\n')}` : messageQuestions(questions))
  return parties.join('\n\n') || 'Avant l’envoi de la campagne, l’offre doit être revue avec vous.'
}
