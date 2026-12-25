// Diff mot à mot de l'écran de résultat (frontend/src/lib/diff.js) : repli du surlignage
// quand les changements du moteur ne se retrouvent pas dans le texte corrigé.
// Jusqu'au 18/11/2026, il appelait une fonction absente de diff-match-patch et levait une erreur.
import { computeWordDiff } from '../../frontend/src/lib/diff.js'

test('compare mot par mot, sans couper les mots', () => {
  expect(computeWordDiff('Nos soldes Black Friday sur tout le site', 'Nos promotions Black Friday sur une sélection')).toEqual([
    { type: 'equal', text: 'Nos ' },
    { type: 'delete', text: 'soldes' },
    { type: 'insert', text: 'promotions' },
    { type: 'equal', text: ' Black Friday sur ' },
    { type: 'delete', text: 'tout le site' },
    { type: 'insert', text: 'une sélection' },
  ])
})

test('un texte identique ne produit aucune différence', () => {
  expect(computeWordDiff('Bonjour\n\nÀ bientôt', 'Bonjour\n\nÀ bientôt')).toEqual([{ type: 'equal', text: 'Bonjour\n\nÀ bientôt' }])
})
