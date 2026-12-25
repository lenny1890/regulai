import { diff_match_patch } from 'diff-match-patch'

// diff-match-patch ne sait découper que par lignes (diff_linesToChars_). L'ancien appel
// à diff_wordsToChars_, qui n'existe pas, levait une erreur dès qu'on affichait le diff.
// Même technique, par mots : chaque mot (ou suite d'espaces) devient un caractère.
function motsEnCaracteres(a, b) {
  const tableau = ['']
  const index = new Map()
  const coder = texte => (texte.match(/\s+|[^\s]+/g) ?? [])
    .map(m => {
      if (!index.has(m)) { index.set(m, tableau.length); tableau.push(m) }
      return String.fromCharCode(index.get(m))
    })
    .join('')
  return { chars1: coder(a), chars2: coder(b), lineArray: tableau }
}

/**
 * Retourne un tableau de segments pour afficher un diff mot-à-mot.
 * Chaque segment : { type: 'equal'|'insert'|'delete', text: string }
 */
export function computeWordDiff(original, corrected) {
  const dmp = new diff_match_patch()

  // Diff au niveau des mots
  const a = motsEnCaracteres(original, corrected)
  const diffs = dmp.diff_main(a.chars1, a.chars2, false)
  // Nettoyage AVANT le décodage : il regroupe alors des mots entiers, et non des lettres
  // (sans quoi « soldes » → « promotions » garderait le « s » commun).
  dmp.diff_cleanupSemantic(diffs)
  dmp.diff_charsToLines_(diffs, a.lineArray)

  return diffs.map(([op, text]) => ({
    type: op === 1 ? 'insert' : op === -1 ? 'delete' : 'equal',
    text,
  }))
}
