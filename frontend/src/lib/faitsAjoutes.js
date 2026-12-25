// Garde-fou de la version corrigée : les nombres (prix, dates, pourcentages, numéros)
// présents dans le texte corrigé mais absents du texte d'origine.
//
// Pourquoi : le 18/11/2026, un rapport montrait une version corrigée avec un produit,
// des prix et un numéro STOP inventés par le modèle. L'agence copie cette version telle
// quelle. La consigne du prompt l'interdit désormais ; ce contrôle ne dépend pas du
// modèle et signale ce qui lui aurait échappé, comme le référentiel fermé le fait pour
// les articles de loi.

// Mentions juridiques que la correction ajoute légitimement (« prix pratiqué les 30
// derniers jours ») : elles ne sont pas des faits sur l'offre.
const MENTIONS_LEGITIMES = [/\b30\s+(?:derniers\s+)?jours\b/gi]

function nombres(texte) {
  let t = String(texte ?? '').replace(/\[[^\]]*\]/g, ' ')  // champs à compléter : jamais signalés
  for (const m of MENTIONS_LEGITIMES) t = t.replace(m, ' ')
  // Un nombre : chiffres, éventuellement groupés par espaces (« 1 299 ») ou décimaux (« 29,90 »).
  return (t.match(/\d+(?:[\s  ]\d{3})*(?:[.,]\d+)?/g) ?? [])
    .map(n => n.replace(/[\s  ]/g, '').replace(',', '.'))
}

export function faitsAjoutes(original, corrige) {
  const presents = new Set(nombres(original))
  return [...new Set(nombres(corrige).filter(n => !presents.has(n)))]
}

export function messageFaitsAjoutes(liste) {
  if (!liste?.length) return null
  const exemples = liste.slice(0, 6).map(n => n.replace('.', ',')).join(', ')
  return `À vérifier avant l’envoi : la version corrigée contient des chiffres absents du texte d’origine (${exemples}${liste.length > 6 ? '…' : ''}). Remplacez-les par les vraies valeurs de l’offre.`
}
