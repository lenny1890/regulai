// Textes d'exemple proposés dans l'éditeur, un par canal.
//
// Objectif : qu'un dirigeant qui arrive sans texte sous la main puisse lancer
// une analyse en un clic. Ces textes sont écrits pour ressembler à ce qu'une
// vraie PME française envoie — ils contiennent donc de vraies non-conformités
// plausibles (mention de désinscription absente, prix de référence non
// justifié, promesse de résultat, allégation de santé...), pas des caricatures.

export const EXEMPLES = {
  formulaire: {
    titre: 'Inscription à un jeu-concours',
    resume: "Formulaire de collecte d'une boutique en ligne",
    texte: `JEU-CONCOURS — Tentez de gagner un week-end pour deux à Annecy !

Prénom : ________
Nom : ________
Adresse e-mail : ________
Date de naissance : ________

[x] J'accepte le règlement du jeu et je souhaite recevoir les bons plans de Maison Lumière et de ses partenaires

Pour valider votre participation, la case ci-dessus doit être cochée.

[ JE PARTICIPE ]

Tirage au sort le 30 novembre. Données traitées par Maison Lumière.`,
  },

  script: {
    titre: "Script d'appel d'un fournisseur d'énergie",
    resume: 'Script remis aux téléconseillers pour une campagne de changement de fournisseur',
    texte: `OUVERTURE
« Bonjour Madame [NOM], Kevin du service clientèle énergie. Je vous appelle suite à votre dossier concernant la hausse des tarifs de l'électricité au 1er février. »

ACCROCHE
« Avec la réforme, tous les foyers doivent faire vérifier leur contrat avant la fin du mois, sinon une majoration s'applique. Je vous propose de passer chez Volta Énergie, partenaire agréé : -15 % garantis sur votre facture. Cette offre n'est valable que pendant notre appel. »

SI LA CLIENTE HÉSITE
« Je comprends, mais la plupart de vos voisins ont déjà fait le changement. Ça ne vous engage à rien, je fais juste le nécessaire pour vous. »

CONCLUSION
« Parfait, je valide votre souscription maintenant. Votre "oui" vaut accord, vous recevrez simplement un e-mail de bienvenue. »`,
  },

  email: {
    titre: 'Email Black Friday d’une boutique en ligne',
    resume: 'Campagne de promotion envoyée à la base clients',
    texte: `Objet : ⚡ SOLDES BLACK FRIDAY : jusqu'à -70 % sur TOUT le site !

Bonjour Camille,

C'est LE moment de l'année : nos soldes Black Friday commencent maintenant !

Jusqu'à -70 % sur toute la boutique
Pull en laine mérinos : 39,90 € au lieu de 129 €
Bottines cuir : 59 € au lieu de 149 €

⏳ Plus que 6 heures ! Après minuit, les prix remontent.
🔥 Stocks ultra-limités : il ne reste que quelques pièces par taille.

Livraison offerte dès 50 € d'achat.

[ J'EN PROFITE ]

À très vite,
L'équipe Maison Lumière`,
  },

  sms: {
    titre: 'SMS Black Friday',
    resume: 'Relance envoyée la veille de la fin de l’opération',
    texte: `MAISON LUMIERE: Derniers jours des SOLDES Black Friday ! -60% sur une selection, code BF60. Vite, stocks limites : maisonlumiere.fr/bf`,
  },

  landing: {
    titre: 'Page d’atterrissage d’un cabinet de conseil',
    resume: 'Formulaire de capture pour un audit gratuit',
    texte: `Faites décoller votre marge en 90 jours

Le cabinet Vallier & Associés accompagne les PME industrielles de 10 à 250 salariés dans l'amélioration de leur performance commerciale.

+45 % de chiffre d'affaires garanti la première année, ou nous vous remboursons.

Plus de 200 dirigeants nous font confiance.
« En six mois, nous avons doublé notre carnet de commandes. » — un dirigeant de la plasturgie

Cabinet certifié Qualiopi.

Recevez votre audit gratuit
Nom · E-mail · Téléphone · Entreprise
[x] J'accepte de recevoir les offres du cabinet et de ses partenaires
Bouton : Je reçois mon audit`,
  },

  publicite: {
    titre: 'Annonce d’un magasin de literie',
    resume: 'Visuel promotionnel diffusé en ligne et en vitrine',
    texte: `LITERIE DU RHÔNE — LIQUIDATION AVANT TRAVAUX

Matelas 160x200 : 899 € 449 €
Le meilleur rapport qualité-prix de la région.

-50 % sur tout le magasin, derniers jours.
Livraison offerte, sans conditions.`,
  },

  social: {
    titre: 'Jeu-concours d’une boutique de prêt-à-porter',
    resume: 'Publication Instagram avec tirage au sort',
    texte: `Tirage au sort ce vendredi.

Pour tenter de gagner un bon d'achat de 200 € dans notre boutique de la rue des Carmes : abonnez-vous au compte, aimez la publication et identifiez deux amies en commentaire. Chaque commentaire supplémentaire vous donne une chance de plus.

Résultat annoncé en story vendredi soir. Bonne chance à toutes.

#concours #jeuconcours #nantes #modefemme #bonplan`,
  },

  influenceur: {
    titre: 'Brief envoyé à une créatrice de contenu',
    resume: 'Collaboration rémunérée pour un complément alimentaire',
    texte: `Brief collaboration — gamme Immunité+ (novembre)

Format : 1 Reel de 30 s + 2 stories.

Message clé : « Depuis que je prends Immunité+ le matin, je ne tombe plus malade de l'hiver. »

À mentionner : la gélule renforce les défenses immunitaires et fait disparaître la fatigue en 7 jours.

Code promo IMMU20 : -20 % pour ta communauté, cumulable, valable tout le mois.

Merci de ne pas écrire « publicité » dans la vidéo, ça casse le côté naturel. Un simple « merci à la marque » en légende suffit.

Rémunération : 600 € + produits offerts.`,
  },
}

// Le canal « Autre » n'a pas d'exemple dédié : on propose celui de l'e-mail,
// qui est le cas le plus courant chez une PME.
export function exemplePour(canal) {
  return EXEMPLES[canal] ?? EXEMPLES.email
}

export function canalDeLExemple(canal) {
  return EXEMPLES[canal] ? canal : 'email'
}
