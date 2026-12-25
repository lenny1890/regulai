// Garde-fou des versions corrigées : chiffres inventés (frontend/src/lib/faitsAjoutes.js).
import { faitsAjoutes, messageFaitsAjoutes } from '../../frontend/src/lib/faitsAjoutes.js'

describe('chiffres ajoutés par la version corrigée', () => {
  test('repère un prix, une date et un numéro STOP inventés (cas réel du 18/11/2026)', () => {
    const original = 'MaBoutique : -30% ce week-end sur tout le site ! Offre limitée.'
    const corrige = 'MaBoutique : -30% du 19 au 21 septembre sur une sélection. Sac à 29,90 € au lieu de 99,90 €. STOP au 36111'
    expect(faitsAjoutes(original, corrige)).toEqual(['19', '21', '29.90', '99.90', '36111'])
  })
  test('ignore les champs à compléter et les chiffres déjà présents', () => {
    const original = 'Pull à 39,90 € au lieu de 129 €, -70 %'
    const corrige = 'Pull à 39,90 € au lieu de 129 € [prix de référence des 30 derniers jours], -70 % jusqu’au [date de fin]'
    expect(faitsAjoutes(original, corrige)).toEqual([])
  })
  test('ignore la mention légale des 30 derniers jours', () => {
    expect(faitsAjoutes('-20 %', '-20 % par rapport au prix pratiqué les 30 derniers jours')).toEqual([])
  })
  test('lit les montants groupés et formule un message seulement si besoin', () => {
    expect(faitsAjoutes('Canapé 1 299 €', 'Canapé 1 299 €')).toEqual([])
    expect(messageFaitsAjoutes([])).toBeNull()
    expect(messageFaitsAjoutes(['29.90'])).toMatch(/29,90/)
  })
})
