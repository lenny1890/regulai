// RÉFÉRENTIEL JURIDIQUE — liste fermée des fondements que le produit sait citer.
//
// POURQUOI CE FICHIER EXISTE
// Le modèle n'écrit plus jamais une référence légale. Il renvoie un identifiant
// (`reference_id`) choisi dans les clés ci-dessous, et c'est le serveur qui rend
// le libellé, la sanction et le lien. Un identifiant hors liste n'est pas affiché.
// Inventer un numéro d'article devient donc structurellement impossible, et non
// « improbable » : c'est la différence entre une consigne de prompt et une garantie.
//
// CHAMP `certitude`
//   'haute'      — référence que je considère comme sûre.
//   'a_verifier' — à faire confirmer par un avocat avant le premier client payant.
// Aucune référence marquée 'a_verifier' ne doit être présentée comme certaine à
// l'utilisateur ; l'UI doit la signaler.
//
// AVERTISSEMENT : ce référentiel a été constitué par une IA à partir de ses
// connaissances, puis d'un audit également mené par une IA. Il n'a PAS été relu
// par un juriste. Faire valider l'ensemble avant toute commercialisation.

export const REFERENTIEL = {
  // ---------------------------------------------------------------- RGPD
  'rgpd-6': {
    domaine: 'RGPD', citation: 'Article 6 du RGPD', certitude: 'haute',
    objet: 'Licéité du traitement',
    explication: "Tout usage de données personnelles doit reposer sur une base légale : consentement, contrat, obligation légale ou intérêt légitime.",
    sanction_plafond: "Jusqu'à 20 M€ ou 4 % du chiffre d'affaires mondial (art. 83-5 RGPD)",
    sanction_realiste: "Mise en demeure de la CNIL dans la majorité des cas",
    canaux: ['email', 'sms', 'push', 'social', 'landing', 'publicite', 'influenceur', 'autre', 'formulaire'],
  },
  'rgpd-7': {
    domaine: 'RGPD', citation: 'Article 7 du RGPD', certitude: 'haute',
    objet: 'Conditions du consentement',
    explication: "Le consentement doit être libre, spécifique, éclairé et univoque, et pouvoir être retiré aussi facilement qu'il a été donné.",
    sanction_plafond: "Jusqu'à 20 M€ ou 4 % du chiffre d'affaires mondial (art. 83-5 RGPD)",
    sanction_realiste: "Mise en demeure, puis amende en cas de manquement persistant",
    canaux: ['email', 'sms', 'push', 'landing', 'autre', 'formulaire'],
  },
  'rgpd-13': {
    domaine: 'RGPD', citation: 'Article 13 du RGPD', certitude: 'haute',
    objet: "Information des personnes lors de la collecte",
    explication: "Quand vous collectez des données directement auprès de quelqu'un, vous devez lui dire qui vous êtes, pourquoi, combien de temps vous les gardez et quels sont ses droits.",
    sanction_plafond: "Jusqu'à 20 M€ ou 4 % du chiffre d'affaires mondial (art. 83-5 RGPD)",
    sanction_realiste: "Mise en demeure de la CNIL",
    canaux: ['landing', 'email', 'autre', 'formulaire', 'script'],
  },
  'rgpd-14': {
    domaine: 'RGPD', citation: 'Article 14 du RGPD', certitude: 'haute',
    objet: "Information lorsque les données n'ont pas été collectées auprès de la personne",
    explication: "Si vous avez acheté ou récupéré un fichier, vous devez informer les personnes de l'origine de leurs données.",
    sanction_plafond: "Jusqu'à 20 M€ ou 4 % du chiffre d'affaires mondial (art. 83-5 RGPD)",
    sanction_realiste: "Mise en demeure de la CNIL",
    canaux: ['email', 'sms', 'push', 'autre'],
  },
  'rgpd-21': {
    domaine: 'RGPD', citation: 'Article 21 du RGPD', certitude: 'haute',
    objet: "Droit d'opposition à la prospection",
    explication: "Toute personne peut s'opposer à tout moment à recevoir de la prospection. Ce droit doit lui être signalé explicitement, séparément du reste, dès la première communication.",
    sanction_plafond: "Jusqu'à 20 M€ ou 4 % du chiffre d'affaires mondial (art. 83-5 RGPD)",
    sanction_realiste: "Mise en demeure de la CNIL",
    canaux: ['email', 'sms', 'push', 'social', 'autre', 'formulaire', 'script'],
  },
  'rgpd-5-1-e': {
    domaine: 'RGPD', citation: 'Article 5, 1, e du RGPD', certitude: 'haute',
    objet: 'Limitation de la conservation',
    explication: "Les données ne peuvent pas être conservées indéfiniment : une durée doit être définie et annoncée.",
    sanction_plafond: "Jusqu'à 20 M€ ou 4 % du chiffre d'affaires mondial (art. 83-5 RGPD)",
    sanction_realiste: "Mise en demeure de la CNIL",
    canaux: ['landing', 'email', 'autre', 'formulaire'],
  },
  'rgpd-9': {
    domaine: 'RGPD', citation: 'Article 9 du RGPD', certitude: 'haute',
    objet: 'Catégories particulières de données',
    explication: "Santé, opinions politiques, religion, orientation sexuelle, origine : ces données bénéficient d'une protection renforcée et ne peuvent servir au ciblage publicitaire qu'à des conditions très strictes.",
    sanction_plafond: "Jusqu'à 20 M€ ou 4 % du chiffre d'affaires mondial (art. 83-5 RGPD)",
    sanction_realiste: "Sanction lourde, la CNIL est peu tolérante sur ce point",
    canaux: ['email', 'social', 'publicite', 'landing', 'autre', 'formulaire'],
  },

  // -------------------------------------------------- PROSPECTION / ePRIVACY
  'cpce-L34-5': {
    domaine: 'Prospection', citation: 'Article L34-5 du Code des postes et des communications électroniques', certitude: 'haute',
    objet: 'Consentement préalable à la prospection par voie électronique',
    explication: "Prospecter un particulier par email ou SMS suppose son accord préalable. Exception : vous pouvez écrire à un client existant pour des produits ou services analogues, si ses coordonnées ont été recueillies directement lors d'une vente. En B2B, l'accord préalable n'est pas exigé si le message concerne la profession du destinataire, mais l'information et le moyen de se désinscrire restent obligatoires.",
    sanction_plafond: "Sanction de la CNIL au titre de la loi n° 78-17 du 6 janvier 1978 modifiée",
    sanction_realiste: "Mise en demeure, puis amende en cas de récidive",
    canaux: ['email', 'sms', 'push', 'formulaire'],
    note: "Ne relève PAS de l'art. 83 RGPD — ne pas confondre les fondements de sanction.",
  },
  'loi78-17-82': {
    domaine: 'Prospection', citation: 'Article 82 de la loi n° 78-17 du 6 janvier 1978 modifiée', certitude: 'haute',
    objet: 'Cookies et traceurs',
    explication: "Déposer un traceur non essentiel suppose le consentement de l'internaute. Refuser doit être aussi simple qu'accepter.",
    sanction_plafond: "Sanction de la CNIL",
    sanction_realiste: "Mise en demeure puis amende — la CNIL sanctionne régulièrement ce manquement",
    canaux: ['landing'],
  },

  // ------------------------------------------- CODE DE LA CONSOMMATION
  'conso-L121-1': {
    domaine: 'Code de la consommation', citation: 'Article L121-1 du Code de la consommation', certitude: 'haute',
    objet: 'Clause générale — pratiques commerciales déloyales',
    explication: "Interdiction générale des pratiques commerciales déloyales.",
    sanction_plafond: "Voir les articles spécifiques (L121-2 et suivants)",
    sanction_realiste: "Fondement rarement invoqué seul",
    canaux: ['email', 'sms', 'landing', 'publicite', 'social', 'influenceur', 'push', 'autre'],
    note: "NE JAMAIS citer seul : c'est la clause générale. Une publicité trompeuse relève de L121-2 ou L121-3.",
  },
  'conso-L121-2': {
    domaine: 'Code de la consommation', citation: 'Article L121-2 du Code de la consommation', certitude: 'haute',
    objet: 'Pratique commerciale trompeuse par action',
    explication: "Une allégation fausse, ou de nature à induire en erreur — y compris par la présentation générale du message — est une pratique trompeuse. Les allégations environnementales en font expressément partie depuis la loi du 22 août 2021.",
    sanction_plafond: "2 ans d'emprisonnement et 300 000 € d'amende, portée jusqu'à 10 % du chiffre d'affaires annuel moyen (art. L132-2)",
    sanction_realiste: "Injonction de la DGCCRF, parfois avec publication de la décision",
    canaux: ['email', 'sms', 'landing', 'publicite', 'social', 'influenceur', 'push', 'autre'],
  },
  'conso-L121-3': {
    domaine: 'Code de la consommation', citation: 'Article L121-3 du Code de la consommation', certitude: 'haute',
    objet: 'Pratique commerciale trompeuse par omission',
    explication: "Omettre une information substantielle — prix réel, durée de l'offre, périmètre, identité du vendeur — rend la pratique trompeuse. Les obligations sont renforcées en cas d'invitation à l'achat.",
    sanction_plafond: "2 ans d'emprisonnement et 300 000 € d'amende, portée jusqu'à 10 % du chiffre d'affaires annuel moyen (art. L132-2)",
    sanction_realiste: "Injonction de la DGCCRF",
    canaux: ['email', 'sms', 'landing', 'publicite', 'social', 'influenceur', 'push', 'autre'],
  },
  'conso-L121-4': {
    domaine: 'Code de la consommation', citation: 'Article L121-4 du Code de la consommation', certitude: 'haute',
    objet: 'Pratiques réputées trompeuses en toutes circonstances',
    explication: "Liste noire : déclarer faussement qu'une offre ne sera disponible que pendant une durée très limitée ou en quantité très limitée (fausse urgence, faux stock), allégations de guérison, « gratuit » alors que payant, incitation directe des enfants à l'achat, faux avis de consommateurs. Aucune justification n'est recevable.",
    sanction_plafond: "2 ans d'emprisonnement et 300 000 € d'amende, portée jusqu'à 10 % du chiffre d'affaires annuel moyen (art. L132-2)",
    sanction_realiste: "Poursuite quasi systématique si constaté",
    canaux: ['email', 'sms', 'landing', 'publicite', 'social', 'influenceur', 'push', 'autre'],
  },
  'conso-L121-6': {
    domaine: 'Code de la consommation', citation: 'Article L121-6 du Code de la consommation', certitude: 'haute',
    objet: 'Pratique commerciale agressive',
    explication: "Sollicitations répétées et insistantes, ou contrainte morale altérant la liberté de choix : urgence artificielle, compte à rebours mensonger, culpabilisation.",
    sanction_plafond: "Peines prévues au Code de la consommation pour les pratiques agressives",
    sanction_realiste: "Injonction de la DGCCRF",
    canaux: ['email', 'sms', 'landing', 'publicite', 'push', 'social', 'autre', 'script'],
  },
  'conso-L112-1-1': {
    domaine: 'Code de la consommation', citation: 'Article L112-1-1 du Code de la consommation', certitude: 'a_verifier',
    objet: 'Annonce de réduction de prix',
    explication: "Le prix barré (prix de référence) doit être le prix le plus bas que vous avez pratiqué au cours des 30 jours précédant la réduction, et vous devez pouvoir le justifier. Règle issue de la directive Omnibus, contrôlée en priorité pendant le Black Friday et les soldes.",
    sanction_plafond: "Amende administrative",
    sanction_realiste: "Contrôle et injonction de la DGCCRF",
    canaux: ['email', 'sms', 'landing', 'publicite', 'social', 'push', 'autre'],
  },
  // Ajouté le 14/10/2026 pour le contrôle des campagnes de Black Friday et de soldes.
  'comm-L310-3': {
    domaine: 'Code de commerce', citation: 'Article L310-3 du Code de commerce', certitude: 'a_verifier',
    objet: 'Usage du mot « soldes »',
    explication: "Le mot « soldes » et ses dérivés ne peuvent être employés que pendant les périodes de soldes fixées par la réglementation (hiver et été), pour écouler des produits en stock. Le Black Friday, les ventes privées ou les « French Days » ne sont pas des soldes : « soldes du Black Friday » est proscrit. Parlez de « promotions » ou de « réductions ».",
    sanction_plafond: "Amende pénale de 15 000 € pour une personne physique, 75 000 € pour une personne morale (art. L310-5 du Code de commerce)",
    sanction_realiste: "Contrôle de la DGCCRF, renforcé pendant le Black Friday",
    canaux: ['email', 'sms', 'landing', 'publicite', 'social', 'influenceur', 'push', 'autre'],
  },
  'conso-L112-1': {
    domaine: 'Code de la consommation', citation: 'Article L112-1 du Code de la consommation', certitude: 'haute',
    objet: 'Information sur les prix',
    explication: "Le prix annoncé doit être le prix toutes taxes comprises effectivement payé par le consommateur.",
    sanction_plafond: "Amende administrative",
    sanction_realiste: "Injonction de la DGCCRF",
    canaux: ['landing', 'email', 'publicite', 'social', 'autre'],
  },
  'conso-L221-5': {
    domaine: 'Code de la consommation', citation: 'Article L221-5 du Code de la consommation', certitude: 'haute',
    objet: 'Informations précontractuelles en vente à distance',
    explication: "Avant un achat en ligne, le client doit connaître les caractéristiques du bien, le prix total, les délais de livraison et son droit de rétractation.",
    sanction_plafond: "Amende administrative",
    sanction_realiste: "Injonction de la DGCCRF",
    canaux: ['landing', 'email', 'autre'],
  },
  'conso-L221-18': {
    domaine: 'Code de la consommation', citation: 'Article L221-18 du Code de la consommation', certitude: 'haute',
    objet: 'Droit de rétractation de quatorze jours',
    explication: "Le consommateur dispose de quatorze jours pour se rétracter d'un achat à distance, sans avoir à se justifier.",
    sanction_plafond: "Amende administrative, et prolongation du délai de rétractation",
    sanction_realiste: "Injonction de la DGCCRF",
    canaux: ['landing', 'email', 'autre'],
  },
  'conso-L312-5': {
    domaine: 'Code de la consommation', citation: 'Article L312-5 du Code de la consommation', certitude: 'a_verifier',
    objet: 'Publicité pour le crédit à la consommation',
    explication: "Mentions obligatoires, exemple représentatif, TAEG, et la mention « Un crédit vous engage et doit être remboursé. Vérifiez vos capacités de remboursement avant de vous engager. »",
    sanction_plafond: "Amende pénale",
    sanction_realiste: "Contrôle DGCCRF ou ACPR",
    canaux: ['email', 'landing', 'publicite', 'social', 'autre'],
  },

  // ------------------------------------------------------------- LCEN
  'lcen-6': {
    domaine: 'LCEN', citation: 'Article 6 de la loi n° 2004-575 du 21 juin 2004 (LCEN)', certitude: 'a_verifier',
    objet: "Mentions légales de l'éditeur d'un site",
    explication: "Un site doit identifier son éditeur : dénomination, adresse, contact, directeur de publication, hébergeur.",
    sanction_plafond: "Amende pénale",
    sanction_realiste: "Rarement poursuivi seul, mais aggrave les autres manquements",
    canaux: ['landing'],
    note: "La loi n° 2024-449 (SREN) a remanié l'architecture de l'article 6 — vérifier la numérotation en vigueur.",
  },
  'lcen-20': {
    domaine: 'LCEN', citation: 'Article 20 de la loi n° 2004-575 du 21 juin 2004 (LCEN)', certitude: 'haute',
    objet: "Identification de la publicité et de l'annonceur",
    explication: "Une communication commerciale doit être identifiable comme telle, et la personne pour le compte de laquelle elle est émise doit être clairement identifiable.",
    sanction_plafond: "Amende pénale",
    sanction_realiste: "Injonction",
    canaux: ['email', 'sms', 'push', 'social', 'publicite', 'influenceur', 'autre'],
  },

  // ------------------------------------------------- RÉGLEMENTATION UE
  'dsa-26': {
    domaine: 'Réglementation UE', citation: 'Article 26 du règlement (UE) 2022/2065 (DSA)', certitude: 'haute',
    objet: 'Transparence de la publicité en ligne',
    explication: "Une publicité en ligne doit être identifiable, indiquer pour le compte de qui elle est diffusée, et exposer les principaux paramètres de ciblage.",
    sanction_plafond: "Jusqu'à 6 % du chiffre d'affaires mondial",
    sanction_realiste: "Visant d'abord les plateformes, mais opposable à l'annonceur",
    canaux: ['social', 'publicite', 'influenceur'],
  },
  'dsa-28': {
    domaine: 'Réglementation UE', citation: 'Article 28 du règlement (UE) 2022/2065 (DSA)', certitude: 'haute',
    objet: 'Protection des mineurs en ligne',
    explication: "La publicité fondée sur le profilage est interdite lorsque le destinataire est un mineur.",
    sanction_plafond: "Jusqu'à 6 % du chiffre d'affaires mondial",
    sanction_realiste: "Contrôle des autorités, risque réputationnel élevé",
    canaux: ['social', 'publicite', 'influenceur', 'push'],
  },

  // -------------------------------------------------- INFLUENCE COMMERCIALE
  'influence-2023-451': {
    domaine: 'Code de la consommation', citation: 'Loi n° 2023-451 du 9 juin 2023 encadrant l\'influence commerciale', certitude: 'a_verifier',
    objet: 'Obligations des influenceurs et des annonceurs',
    explication: "La mention « Publicité » ou « Collaboration commerciale » doit être claire, lisible et visible pendant toute la durée du contenu. Mentions « Images retouchées » ou « Images virtuelles » le cas échéant. Interdictions sectorielles (chirurgie esthétique, certains produits financiers, jeux d'argent).",
    sanction_plafond: "2 ans d'emprisonnement et 300 000 € d'amende",
    sanction_realiste: "Contrôle DGCCRF, suppression du contenu",
    canaux: ['influenceur', 'social'],
    note: "Texte modifié depuis sa publication pour mise en conformité avec le droit de l'Union — vérifier la version en vigueur.",
  },

  // ---------------------------------------------------- SANTÉ PUBLIQUE
  'csp-L3323-4': {
    domaine: 'Santé publique', citation: 'Article L3323-4 du Code de la santé publique', certitude: 'haute',
    objet: 'Publicité pour les boissons alcooliques (loi Évin)',
    explication: "Le contenu doit être strictement informatif et objectif : degré, origine, composition, mode de consommation. Un registre festif ou valorisant l'ivresse est illicite en lui-même. Le message sanitaire est obligatoire.",
    sanction_plafond: "75 000 € d'amende, pouvant être portée à 50 % des dépenses publicitaires engagées",
    sanction_realiste: "Poursuite par les associations agréées, retrait de la campagne",
    canaux: ['email', 'landing', 'publicite', 'social', 'influenceur', 'autre'],
  },
  'csp-L3512-4': {
    domaine: 'Santé publique', citation: 'Article L3512-4 du Code de la santé publique', certitude: 'a_verifier',
    objet: 'Interdiction de la publicité pour le tabac',
    explication: "La propagande et la publicité, directes ou indirectes, en faveur du tabac sont interdites par principe.",
    sanction_plafond: "100 000 € d'amende",
    sanction_realiste: "Poursuite quasi systématique",
    canaux: ['email', 'landing', 'publicite', 'social', 'influenceur', 'autre'],
  },
  'csp-L2133-1': {
    domaine: 'Santé publique', citation: 'Article L2133-1 du Code de la santé publique', certitude: 'a_verifier',
    objet: 'Messages sanitaires sur la publicité alimentaire',
    explication: "La publicité pour certains aliments et boissons doit être accompagnée d'un message sanitaire (« Pour votre santé, mangez au moins cinq fruits et légumes par jour »).",
    sanction_plafond: "Amende pouvant atteindre 2 % des dépenses publicitaires engagées",
    sanction_realiste: "Contrôle administratif",
    canaux: ['email', 'landing', 'publicite', 'social', 'influenceur', 'autre'],
  },
  'ue-1924-2006': {
    domaine: 'Réglementation UE', citation: 'Règlement (CE) n° 1924/2006', certitude: 'haute',
    objet: 'Allégations nutritionnelles et de santé',
    explication: "Seules les allégations de santé autorisées au registre de l'Union peuvent être utilisées. Une allégation thérapeutique sur un produit qui n'est pas un médicament est interdite.",
    sanction_plafond: "Amende administrative, retrait du produit",
    sanction_realiste: "Contrôle DGCCRF",
    canaux: ['email', 'landing', 'publicite', 'social', 'influenceur', 'autre'],
  },

  // ----------------------------------------------------- ENVIRONNEMENT
  'env-L229-62': {
    domaine: 'Environnement', citation: "Article L229-62 du Code de l'environnement", certitude: 'a_verifier',
    objet: 'Allégations de neutralité carbone',
    explication: "Affirmer qu'un produit est « neutre en carbone », « zéro carbone » ou intégralement compensé suppose de publier un rapport justificatif accessible au public.",
    sanction_plafond: "Amende administrative, jusqu'à 100 000 €",
    sanction_realiste: "Contrôle DGCCRF, et qualification possible de pratique trompeuse (L121-2)",
    canaux: ['email', 'landing', 'publicite', 'social', 'influenceur', 'autre'],
  },

  // -------------------------------------------------------------- AMF
  'amf-L621-15': {
    domaine: 'AMF', citation: 'Article L621-15 du Code monétaire et financier', certitude: 'a_verifier',
    objet: "Pouvoir de sanction de l'Autorité des marchés financiers",
    explication: "Toute communication sur un placement financier doit être exacte, claire et non trompeuse. Promettre un rendement garanti ou une absence de risque est interdit.",
    sanction_plafond: "Sanctions très élevées pour les personnes morales",
    sanction_realiste: "Mise en garde publique de l'AMF, puis sanction",
    canaux: ['email', 'landing', 'publicite', 'social', 'influenceur', 'sms', 'autre'],
  },
  'ue-mica-7': {
    domaine: 'Réglementation UE', citation: 'Article 7 du règlement (UE) 2023/1114 (MiCA)', certitude: 'a_verifier',
    objet: 'Communications commerciales sur les crypto-actifs',
    explication: "Elles doivent être loyales, claires, non trompeuses, identifiables comme telles et cohérentes avec le livre blanc.",
    sanction_plafond: "Sanctions administratives",
    sanction_realiste: "Intervention de l'AMF",
    canaux: ['email', 'landing', 'publicite', 'social', 'influenceur', 'autre'],
  },


  // ------------------------------------------- VALIDITÉ DU CONSENTEMENT
  // Ajoutées pour le contrôle des formulaires de collecte (idée A1). Elles servent
  // à repérer des signaux d'invalidité VISIBLES dans le texte d'un formulaire.
  // Elles ne permettent pas d'attester qu'un consentement est valide : cela
  // dépend de faits que l'outil ne voit pas.
  'rgpd-4-11': {
    domaine: 'RGPD', citation: 'Article 4, point 11, du RGPD', certitude: 'haute',
    objet: 'Définition du consentement',
    explication: "Le consentement doit être libre, spécifique, éclairé et univoque, et résulter d'un acte positif clair. Une seule case pour plusieurs usages, ou une formulation vague, ne remplit pas ces conditions.",
    sanction_plafond: "Jusqu'à 20 M€ ou 4 % du chiffre d'affaires mondial (art. 83-5 RGPD)",
    sanction_realiste: "Mise en demeure de la CNIL ; les données collectées ne peuvent plus servir à la prospection",
    canaux: ['formulaire', 'landing'],
  },
  'rgpd-7-2': {
    domaine: 'RGPD', citation: 'Article 7, paragraphe 2, du RGPD', certitude: 'haute',
    objet: 'Demande de consentement distincte',
    explication: "Si le consentement est demandé en même temps que d'autres choses (acceptation des conditions générales, par exemple), la demande doit en être clairement distinguée. Un consentement noyé dans les CGV n'est pas valable.",
    sanction_plafond: "Jusqu'à 20 M€ ou 4 % du chiffre d'affaires mondial (art. 83-5 RGPD)",
    sanction_realiste: "Mise en demeure de la CNIL",
    canaux: ['formulaire', 'landing'],
  },
  'rgpd-7-3': {
    domaine: 'RGPD', citation: 'Article 7, paragraphe 3, du RGPD', certitude: 'haute',
    objet: 'Retrait du consentement',
    explication: "La personne doit pouvoir retirer son consentement à tout moment, aussi simplement qu'elle l'a donné, et en être informée avant de consentir.",
    sanction_plafond: "Jusqu'à 20 M€ ou 4 % du chiffre d'affaires mondial (art. 83-5 RGPD)",
    sanction_realiste: "Mise en demeure de la CNIL",
    canaux: ['formulaire', 'landing', 'email'],
  },
  'rgpd-7-4': {
    domaine: 'RGPD', citation: 'Article 7, paragraphe 4, du RGPD', certitude: 'haute',
    objet: 'Consentement conditionnant un service',
    explication: "Subordonner un service, un téléchargement ou une participation au consentement à la prospection, alors que ce consentement n'est pas nécessaire au service, compromet son caractère libre.",
    sanction_plafond: "Jusqu'à 20 M€ ou 4 % du chiffre d'affaires mondial (art. 83-5 RGPD)",
    sanction_realiste: "Mise en demeure de la CNIL",
    canaux: ['formulaire', 'landing'],
  },
  'rgpd-cons-32': {
    domaine: 'RGPD', citation: 'Considérant 32 du RGPD', certitude: 'haute',
    objet: 'Silence, cases cochées par défaut, inactivité',
    explication: "Le consentement suppose un acte positif clair. Une case cochée par défaut, le silence ou l'inactivité ne valent pas consentement.",
    sanction_plafond: "Jusqu'à 20 M€ ou 4 % du chiffre d'affaires mondial (art. 83-5 RGPD)",
    sanction_realiste: "Mise en demeure de la CNIL ; les contacts ainsi recueillis ne peuvent pas être prospectés",
    canaux: ['formulaire', 'landing'],
  },
  'cjue-planet49': {
    domaine: 'RGPD', citation: 'CJUE, 1er octobre 2019, Planet49, C-673/17', certitude: 'haute',
    objet: 'Case précochée',
    explication: "La Cour de justice de l'Union européenne a jugé qu'une case cochée par défaut, que l'utilisateur doit décocher pour refuser, ne constitue pas un consentement valable.",
    sanction_plafond: "Jusqu'à 20 M€ ou 4 % du chiffre d'affaires mondial (art. 83-5 RGPD)",
    sanction_realiste: "Mise en demeure de la CNIL",
    canaux: ['formulaire', 'landing'],
  },

  // ------------------------------------------------- DÉMARCHAGE TÉLÉPHONIQUE
  // Régime du consentement préalable entré en vigueur le 11 août 2026 (loi n° 2025-594
  // du 30 juin 2025, art. 13, et décret d'application publié au JO du 25 juillet 2026).
  // Constitué le 14 octobre 2026 à partir de sources secondaires (Club des juristes,
  // Blog du Modérateur, DGCCRF citée par ces sources) : Légifrance refuse l'accès
  // automatisé. Tout est donc 'a_verifier' jusqu'à la relecture de l'avocat.
  'conso-L223-1': {
    domaine: 'Démarchage téléphonique', citation: 'Article L223-1 du Code de la consommation', certitude: 'a_verifier',
    objet: 'Consentement préalable au démarchage téléphonique',
    explication: "Depuis le 11 août 2026, un professionnel ne peut appeler un consommateur pour le démarcher qu'avec son consentement préalable : libre, spécifique, éclairé, univoque et révocable. Il ne peut résulter ni d'une mention prérédigée, ni d'une case cochée par défaut, ni d'un renouvellement tacite. Exceptions : un appel portant sur l'objet d'un contrat en cours, et la vente d'abonnements à la presse. La prospection entre professionnels n'est pas concernée.",
    sanction_plafond: "Amende administrative annoncée jusqu'à 75 000 € pour une personne physique et 375 000 € pour une personne morale, avec publication de la sanction",
    sanction_realiste: "Contrôle et amende administrative de la DGCCRF, publiée",
    canaux: ['formulaire', 'script'],
  },
  'demarchage-preuve': {
    domaine: 'Démarchage téléphonique', citation: "Décret d'application de l'article L223-1 du Code de la consommation, publié au Journal officiel du 25 juillet 2026", certitude: 'a_verifier',
    objet: 'Durée, traçabilité et conservation du consentement',
    explication: "Le consentement au démarchage téléphonique vaut un an au maximum et peut être retiré à tout moment, y compris à l'oral. Il doit être vérifiable et traçable (date, heure, informations données à la personne). Le professionnel conserve cette trace au moins trois ans et la remet au consommateur qui la demande. La charge de la preuve pèse sur le professionnel.",
    sanction_plafond: "Amende administrative annoncée jusqu'à 75 000 € pour une personne physique et 375 000 € pour une personne morale",
    sanction_realiste: "Contrôle de la DGCCRF ; l'absence de trace empêche de démontrer le consentement",
    canaux: ['formulaire', 'script'],
  },
  'demarchage-secteurs': {
    domaine: 'Démarchage téléphonique', citation: 'Article L223-1 du Code de la consommation', certitude: 'a_verifier',
    objet: 'Secteurs où le démarchage téléphonique est interdit',
    explication: "Le démarchage téléphonique reste interdit, même avec un consentement, pour la rénovation énergétique, l'adaptation du logement à la perte d'autonomie et le compte personnel de formation (CPF).",
    sanction_plafond: "Amende administrative annoncée jusqu'à 75 000 € pour une personne physique et 375 000 € pour une personne morale",
    sanction_realiste: "Amende administrative de la DGCCRF ; secteurs particulièrement contrôlés",
    canaux: ['formulaire', 'script'],
    note: "Fondement exact de l'interdiction pour le CPF à confirmer par l'avocat.",
  },
  'demarchage-horaires': {
    domaine: 'Démarchage téléphonique', citation: 'Décret n° 2022-1313 du 13 octobre 2022', certitude: 'a_verifier',
    objet: 'Jours, horaires et fréquence des appels',
    explication: "Les appels de démarchage ne sont autorisés que du lundi au vendredi, de 10 h à 13 h et de 14 h à 20 h, jamais les samedis, dimanches et jours fériés, et au plus quatre fois par période de 30 jours pour un même consommateur.",
    sanction_plafond: "Amende administrative",
    sanction_realiste: "Contrôle de la DGCCRF",
    canaux: ['script'],
  },
  'conso-L221-16': {
    domaine: 'Démarchage téléphonique', citation: 'Article L221-16 du Code de la consommation', certitude: 'a_verifier',
    objet: "Présentation en début d'appel et confirmation écrite",
    explication: "Au début de l'appel, le professionnel indique clairement son identité, celle de l'entreprise pour le compte de laquelle il appelle, et la nature commerciale de l'appel. Si l'appel aboutit à une offre, le consommateur reçoit une confirmation écrite sur support durable et n'est engagé que par sa signature ou son accord écrit.",
    sanction_plafond: "Amende administrative ; un contrat conclu sans confirmation écrite n'engage pas le consommateur",
    sanction_realiste: "Contrôle de la DGCCRF, contestation du contrat par le client",
    canaux: ['script'],
  },

  // ------------------------------------------------------------- ARPP
  'arpp-deonto': {
    domaine: 'ARPP', citation: 'Recommandations déontologiques de l\'ARPP', certitude: 'haute',
    objet: 'Déontologie publicitaire professionnelle',
    explication: "Règles professionnelles d'autorégulation, sans portée juridique contraignante. Le risque est un refus de diffusion ou une décision publiée du Jury de déontologie publicitaire.",
    sanction_plafond: "Aucune sanction juridique — refus de diffusion, décision publiée",
    sanction_realiste: "Risque réputationnel uniquement",
    canaux: ['email', 'landing', 'publicite', 'social', 'influenceur', 'sms', 'push', 'autre'],
    note: "Sans portée contraignante : ne doit jamais à elle seule rendre un texte non publiable.",
  },
}

// Recherche Légifrance construite depuis la citation. Légifrance protège son site
// contre l'accès automatisé, cette URL n'a donc pas pu être vérifiée par un script :
// elle est destinée à un clic depuis un vrai navigateur.
function lienSource(entree) {
  if (entree.citation.startsWith('CJUE')) {
    return 'https://eur-lex.europa.eu/legal-content/FR/TXT/?uri=CELEX%3A62017CJ0673'
  }
  if (entree.domaine === 'RGPD') {
    return 'https://eur-lex.europa.eu/legal-content/FR/TXT/?uri=CELEX%3A32016R0679'
  }
  if (entree.domaine === 'ARPP') return 'https://www.arpp.org/'
  // Identifiant du décret relevé dans l'article du Club des juristes du 14/10/2026.
  if (entree.citation.startsWith("Décret d'application de l'article L223-1")) {
    return 'https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000054483939'
  }
  return `https://www.legifrance.gouv.fr/search/all?query=${encodeURIComponent(entree.citation)}`
}

export const IDS_VALIDES = Object.keys(REFERENTIEL)

/** Identifiants proposables pour un canal donné, pour construire le prompt. */
export function idsPourCanal(canal) {
  return IDS_VALIDES.filter(id => REFERENTIEL[id].canaux.includes(canal))
}

/**
 * Résout un identifiant renvoyé par le modèle.
 * @returns l'entrée enrichie, ou null si l'identifiant est inconnu — auquel cas
 *   aucune référence ne doit être affichée.
 */
export function resoudre(referenceId) {
  const e = REFERENTIEL[referenceId]
  if (!e) return null
  return {
    reference_id: referenceId,
    domaine: e.domaine,
    citation: e.citation,
    objet: e.objet,
    explication: e.explication,
    sanction_plafond: e.sanction_plafond,
    sanction_realiste: e.sanction_realiste,
    certitude: e.certitude,
    source_url: lienSource(e),
    ...(e.note ? { note: e.note } : {}),
  }
}

/** Source affichable d'un identifiant : { citation, source_url, certitude }, ou null s'il est inconnu. */
export function sourceDe(referenceId) {
  const ref = typeof referenceId === 'string' ? resoudre(referenceId) : null
  return ref ? { reference_id: referenceId, citation: ref.citation, source_url: ref.source_url, certitude: ref.certitude } : null
}

const MAX_CHANGEMENTS = 5

/**
 * Changements renvoyés par le modèle (« ce qu'on a changé, et pourquoi »). Comme pour
 * les risques, le modèle ne donne qu'un identifiant : la source vient du référentiel,
 * et un identifiant inconnu est retiré. Un changement dont `apres` ne figure pas dans
 * le texte corrigé est conservé ; l'écran ne le surligne simplement pas.
 */
export function resoudreChangements(liste) {
  if (!Array.isArray(liste)) return []
  return liste
    .filter(c => c && typeof c === 'object' && typeof c.apres === 'string' && c.apres.trim())
    .slice(0, MAX_CHANGEMENTS)
    .map(c => {
      const source = sourceDe(c.reference_id)
      return {
        avant: typeof c.avant === 'string' ? c.avant : '',
        apres: c.apres,
        pourquoi: typeof c.pourquoi === 'string' ? c.pourquoi : '',
        reference_id: source ? c.reference_id : null,
        source,
      }
    })
}
