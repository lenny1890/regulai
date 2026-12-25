import { resoudre, REFERENTIEL } from './referentiel.js'

// GRILLE DU DOSSIER DE DILIGENCE (idée A2, docs/plans/2026-10-09-dossier-de-diligence.md)
//
// Pour une campagne de prospection, l'agence montre SA PROPRE DILIGENCE : elle a demandé
// les pièces de consentement à son client, relevé celles qui manquent, l'a alerté et a noté
// sa décision. Ce n'est pas une preuve du consentement : seul l'annonceur, responsable du
// traitement, peut la rapporter (art. 7.1 RGPD).
//
// Règles de cette grille :
// - fermée et versionnée, comme le référentiel ; chaque pièce renvoie à un identifiant
//   du référentiel, jamais à une référence écrite en dur ;
// - les statuts sont DÉCLARÉS par l'agence : RegulAI ne reçoit aucune pièce ;
// - le résultat ne dit jamais qu'un consentement est valide, seulement si le dossier
//   est complet au regard de cette grille.

export const GRILLE_VERSION = '2026-10-14.v2'

export const STATUTS = ['fourni', 'manquant', 'sans_objet']

// essentielle : une pièce essentielle manquante déclenche un signal d'alerte, et ne
// peut pas être déclarée « sans objet ».
export const SEGMENTS = {
  b2c: {
    libelle: 'Particuliers ayant donné leur accord',
    aide: "Les destinataires sont des particuliers qui ont accepté de recevoir de la prospection, par exemple en s'inscrivant à une newsletter.",
    pieces: [
      { id: 'formulaire', fondement: 'rgpd-13', essentielle: true,
        libelle: 'Le texte du formulaire de collecte, dans la version utilisée',
        aide: 'Le texte exact présenté aux personnes au moment de la collecte.',
        si_manquant: "Sans le texte du formulaire, impossible de vérifier ce qui a été présenté aux personnes." },
      { id: 'case_non_cochee', fondement: 'rgpd-cons-32', essentielle: true,
        libelle: "La case d'accord n'était pas cochée par défaut",
        aide: "Une capture de l'interface, ou la configuration de l'outil de formulaire.",
        si_manquant: "Une case cochée par défaut ne vaut pas accord : ce point doit pouvoir être établi." },
      { id: 'demande_distincte', fondement: 'rgpd-7-2', essentielle: true,
        libelle: "L'accord a été demandé séparément des conditions générales",
        aide: "L'accord à la prospection ne doit pas être confondu avec l'acceptation des CGV ou d'un règlement.",
        si_manquant: "Un accord noyé dans les conditions générales n'est pas valable." },
      { id: 'horodatage', fondement: 'rgpd-7', essentielle: true,
        libelle: "La date de l'accord, ou le journal de double opt-in",
        aide: "Exportable depuis la plupart des outils d'emailing (Brevo, Mailchimp…).",
        si_manquant: "Sans date ni journal, l'annonceur ne peut pas démontrer quand l'accord a été donné." },
      { id: 'source', fondement: 'rgpd-14', essentielle: true,
        libelle: 'La provenance des contacts (site, salon, jeu-concours, fichier loué…)',
        aide: "Si le fichier vient d'un tiers, son contrat et l'accord des personnes à la transmission.",
        si_manquant: "Un fichier de provenance inconnue est le premier motif de sanction en prospection." },
      { id: 'information', fondement: 'rgpd-13', essentielle: false,
        libelle: "La mention d'information remise lors de la collecte",
        aide: 'Qui collecte, pour quoi faire, combien de temps, quels droits.',
        si_manquant: "L'information des personnes lors de la collecte doit pouvoir être produite." },
      { id: 'retrait', fondement: 'rgpd-7-3', essentielle: true,
        libelle: 'Un moyen simple de retirer son accord, présent dans le message',
        aide: 'Lien de désinscription dans un email, mention « STOP » dans un SMS.',
        si_manquant: "Le retrait de l'accord doit être aussi simple que son recueil." },
    ],
  },
  client_existant: {
    libelle: "Clients existants (exception pour produits analogues)",
    aide: "Les destinataires sont des clients de l'annonceur, prospectés pour des produits analogues à ceux qu'ils ont achetés, sans accord préalable.",
    pieces: [
      { id: 'vente', fondement: 'cpce-L34-5', essentielle: true,
        libelle: "Les coordonnées ont été recueillies lors d'une vente ou d'une prestation",
        aide: 'Une simple inscription sans achat ne suffit pas à relever de cette exception.',
        si_manquant: "Sans vente préalable, l'exception ne s'applique pas : un accord préalable est requis." },
      { id: 'meme_entite', fondement: 'cpce-L34-5', essentielle: true,
        libelle: "Le message est envoyé par l'entreprise qui a vendu",
        aide: "L'exception ne couvre pas les produits d'une autre société, même du même groupe.",
        si_manquant: "Si l'expéditeur n'est pas le vendeur, l'exception ne s'applique pas." },
      { id: 'produits_analogues', fondement: 'cpce-L34-5', essentielle: true,
        libelle: 'Les produits promus sont analogues à ceux déjà achetés',
        aide: 'Un client de chaussures prospecté pour un crédit ne relève pas de cette exception.',
        si_manquant: "Pour des produits non analogues, un accord préalable est requis." },
      { id: 'opposition_collecte', fondement: 'cpce-L34-5', essentielle: true,
        libelle: 'Le client a pu refuser la prospection au moment de la collecte',
        aide: 'Une capture du tunnel de commande ou du formulaire de compte.',
        si_manquant: "La possibilité de refuser dès la collecte est une condition de l'exception." },
      { id: 'opposition_message', fondement: 'rgpd-21', essentielle: true,
        libelle: "Un moyen de s'opposer, présent dans le message",
        aide: 'Lien de désinscription ou mention « STOP ».',
        si_manquant: "Chaque message doit permettre de s'opposer à la prospection." },
      { id: 'conservation', fondement: 'rgpd-5-1-e', essentielle: false,
        libelle: 'La date du dernier achat, pour respecter la durée de conservation',
        aide: 'Un client inactif depuis longtemps ne doit plus être prospecté.',
        si_manquant: "Sans date de dernier achat, la durée de conservation ne peut pas être contrôlée." },
    ],
  },
  b2b: {
    libelle: 'Professionnels (B2B)',
    aide: "Les destinataires sont des professionnels, contactés à leur adresse professionnelle pour une offre en rapport avec leur métier.",
    pieces: [
      { id: 'rapport_profession', fondement: 'cpce-L34-5', essentielle: true,
        libelle: "L'offre est en rapport avec la fonction des destinataires",
        aide: 'Une offre de logiciel comptable envoyée à des comptables, par exemple.',
        si_manquant: "Sans rapport avec la profession, un accord préalable est requis comme pour un particulier." },
      { id: 'source', fondement: 'rgpd-14', essentielle: true,
        libelle: 'La provenance des adresses',
        aide: "Annuaire, salon, site de l'entreprise, fichier loué…",
        si_manquant: "La provenance des adresses doit pouvoir être indiquée aux personnes." },
      { id: 'information', fondement: 'rgpd-14', essentielle: false,
        libelle: "Les destinataires ont été informés de l'utilisation de leur adresse",
        aide: 'Au plus tard lors du premier message.',
        si_manquant: "Les professionnels doivent être informés de l'utilisation de leurs données." },
      { id: 'opposition_message', fondement: 'rgpd-21', essentielle: true,
        libelle: "Un moyen de s'opposer, présent dans le message",
        aide: 'Lien de désinscription.',
        si_manquant: "Chaque message doit permettre de s'opposer à la prospection." },
    ],
  },
  // Ajouté le 14/10/2026 : régime du consentement préalable au démarchage téléphonique,
  // en vigueur depuis le 11 août 2026. Fondements tous 'a_verifier' dans le référentiel.
  telephone: {
    libelle: 'Démarchage téléphonique de particuliers',
    aide: "Les personnes appelées sont des particuliers, démarchés par téléphone. Depuis le 11 août 2026, chaque appel suppose leur accord préalable, que le professionnel doit pouvoir démontrer.",
    pieces: [
      { id: 'formulaire', fondement: 'conso-L223-1', essentielle: true,
        libelle: "Le texte du formulaire où la personne a accepté d'être appelée, dans la version utilisée",
        aide: "Y compris les formulaires des fournisseurs de leads, si les contacts sont achetés.",
        si_manquant: "Sans le texte du formulaire, impossible de vérifier ce qui a été présenté à la personne avant son accord." },
      { id: 'case_distincte', fondement: 'conso-L223-1', essentielle: true,
        libelle: "L'accord à être appelé était une case ou une action distincte, non cochée par défaut",
        aide: "Distincte de l'accord pour les emails ou SMS et des conditions générales. Une capture de l'interface suffit.",
        si_manquant: "Un accord prérédigé, coché par défaut ou noyé dans les conditions générales ne peut pas être retenu." },
      { id: 'appelant_nomme', fondement: 'conso-L223-1', essentielle: true,
        libelle: "Le formulaire nommait l'entreprise qui appellerait, et l'objet des appels",
        aide: "Un accord donné à des « partenaires » non nommés n'est pas spécifique.",
        si_manquant: "La personne doit savoir qui l'appellera et pour quoi : sans cela, l'accord n'est pas spécifique ni éclairé." },
      { id: 'horodatage', fondement: 'demarchage-preuve', essentielle: true,
        libelle: "La date et l'heure de chaque accord, avec les informations données à la personne",
        aide: "Exportable depuis l'outil de formulaire, le CRM, ou fournie par le vendeur de leads.",
        si_manquant: "Sans trace datée de chaque accord, le professionnel ne peut pas démontrer qu'il pouvait appeler." },
      { id: 'moins_un_an', fondement: 'demarchage-preuve', essentielle: true,
        libelle: "Les accords utilisés pour cette campagne datent de moins d'un an",
        aide: "Un filtre sur la date d'accord dans le fichier d'appel, avant chaque campagne.",
        si_manquant: "Un accord de plus d'un an ne permet plus d'appeler la personne." },
      { id: 'conservation', fondement: 'demarchage-preuve', essentielle: true,
        libelle: "La trace des accords est conservée au moins trois ans et peut être remise à la personne",
        aide: "Où elle est stockée, qui peut l'extraire, en combien de temps.",
        si_manquant: "La trace doit être conservée trois ans et remise au consommateur qui la demande." },
      { id: 'retrait', fondement: 'demarchage-preuve', essentielle: true,
        libelle: "Une procédure pour enregistrer un retrait d'accord, y compris à l'oral, et ne plus appeler",
        aide: "Une liste d'exclusion mise à jour, consultée avant chaque campagne.",
        si_manquant: "Une personne qui a retiré son accord, même au téléphone, ne doit plus être appelée." },
      { id: 'secteur', fondement: 'demarchage-secteurs', essentielle: true,
        libelle: "L'objet des appels ne relève pas d'un secteur interdit",
        aide: "Rénovation énergétique, adaptation du logement à la perte d'autonomie, CPF : interdits même avec accord.",
        si_manquant: "Dans ces secteurs, le démarchage téléphonique est interdit en toutes circonstances." },
      { id: 'fournisseur', fondement: 'demarchage-preuve', essentielle: false,
        libelle: "Si les contacts sont achetés : le contrat oblige le fournisseur à transmettre la trace de chaque accord",
        aide: "Sans objet si tous les contacts sont recueillis directement.",
        si_manquant: "C'est celui qui appelle qui doit démontrer l'accord : la trace doit pouvoir être obtenue du fournisseur." },
      { id: 'script', fondement: 'conso-L221-16', essentielle: false,
        libelle: "Le script présente l'appelant, l'entreprise et l'objet commercial dès le début de l'appel",
        aide: "Le script peut être contrôlé dans RegulAI (type de texte « Script d'appel »).",
        si_manquant: "La présentation en début d'appel est une obligation propre au démarchage téléphonique." },
      { id: 'horaires', fondement: 'demarchage-horaires', essentielle: false,
        libelle: "Les jours, horaires et la fréquence d'appel sont paramétrés dans l'outil d'appel",
        aide: "Du lundi au vendredi, 10 h-13 h et 14 h-20 h, quatre appels au plus par période de 30 jours.",
        si_manquant: "Les jours, horaires et la fréquence des appels sont encadrés." },
    ],
  },
}

export const DECISIONS = {
  envoi_suspendu: 'Envoi suspendu dans l’attente des pièces',
  pieces_completees: 'Pièces complétées par le client',
  envoi_maintenu: 'Envoi maintenu par le client malgré l’alerte',
}

export const LIBELLES_STATUT = {
  a_completer: 'À compléter',
  incomplet: 'Pièces manquantes',
  complet: 'Dossier complet (pièces déclarées)',
}

// Signaux d'invalidité du consentement que l'analyse d'un formulaire (idée A1) peut
// relever. S'ils figurent dans le formulaire rattaché, ils deviennent des alertes.
const FONDEMENTS_INVALIDITE = ['cjue-planet49', 'rgpd-cons-32', 'rgpd-7-2', 'rgpd-7-4', 'rgpd-4-11', 'conso-L223-1', 'demarchage-secteurs']
const CITATION_VERS_ID = new Map(Object.entries(REFERENTIEL).map(([id, e]) => [e.citation, id]))

/** La grille telle qu'envoyée à l'interface, fondements résolus depuis le référentiel. */
export function grillePublique() {
  const segments = {}
  for (const [cle, seg] of Object.entries(SEGMENTS)) {
    segments[cle] = {
      libelle: seg.libelle,
      aide: seg.aide,
      pieces: seg.pieces.map(p => ({ ...p, fondement: resoudre(p.fondement) })),
    }
  }
  return { version: GRILLE_VERSION, segments, decisions: DECISIONS, libelles_statut: LIBELLES_STATUT }
}

/**
 * Valide un enregistrement venant de l'interface. Renvoie { erreur } ou { reponses }
 * nettoyées : seules les pièces du segment sont conservées.
 */
export function validerReponses(segment, reponses) {
  const seg = SEGMENTS[segment]
  if (!seg) return { erreur: 'Segment inconnu' }
  if (reponses != null && (typeof reponses !== 'object' || Array.isArray(reponses))) {
    return { erreur: 'Réponses invalides' }
  }
  const propres = {}
  for (const [id, r] of Object.entries(reponses ?? {})) {
    const piece = seg.pieces.find(p => p.id === id)
    if (!piece) return { erreur: `Pièce inconnue pour ce segment : ${id}` }
    if (!r || typeof r !== 'object') return { erreur: `Réponse invalide pour ${id}` }
    if (!STATUTS.includes(r.statut)) return { erreur: `Statut invalide pour ${id}` }
    if (r.statut === 'sans_objet' && piece.essentielle) {
      return { erreur: `« ${piece.libelle} » est une pièce essentielle : elle ne peut pas être sans objet` }
    }
    const ou = typeof r.ou === 'string' ? r.ou.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 300) : ''
    propres[id] = { statut: r.statut, ou }
  }
  return { reponses: propres }
}

/**
 * Évalue un dossier. Pure et déterministe : aucune IA, aucun accès réseau.
 *
 * @param segment        clé de SEGMENTS
 * @param reponses       { [pieceId]: { statut, ou } }
 * @param risquesFormulaire  risques de l'analyse « formulaire » rattachée, ou null
 * @returns { statut, libelle_statut, nb_pieces, nb_fournies, manquantes, non_renseignees, alertes }
 */
export function evaluerDiligence(segment, reponses, risquesFormulaire = null) {
  const seg = SEGMENTS[segment]
  if (!seg) throw new Error(`Segment inconnu : ${segment}`)
  const r = reponses ?? {}
  const applicables = seg.pieces.filter(p => r[p.id]?.statut !== 'sans_objet')
  const nonRenseignees = applicables.filter(p => !r[p.id])
  const manquantes = applicables.filter(p => r[p.id]?.statut === 'manquant')
  const fournies = applicables.filter(p => r[p.id]?.statut === 'fourni')

  const alertes = []
  for (const p of manquantes) {
    if (p.essentielle) {
      alertes.push({ type: 'piece_manquante', piece: p.id, message: p.si_manquant, fondement: resoudre(p.fondement) })
    }
  }
  // Ce que l'analyse du formulaire rattaché a relevé. Les risques stockés portent
  // soit l'identifiant (analyses récentes), soit seulement la citation (anciennes).
  for (const risque of Array.isArray(risquesFormulaire) ? risquesFormulaire : []) {
    const id = risque?.reference_id ?? CITATION_VERS_ID.get(risque?.article)
    if (FONDEMENTS_INVALIDITE.includes(id) && risque?.severity === 'high') {
      alertes.push({
        type: 'formulaire',
        message: `Le formulaire de collecte présente un signal d'invalidité : ${risque.title}`,
        fondement: resoudre(id),
      })
    }
  }

  const statut = nonRenseignees.length > 0 ? 'a_completer' : manquantes.length > 0 ? 'incomplet' : 'complet'
  // « Complet » ne doit pas rassurer à tort : toutes les pièces peuvent être déclarées
  // alors que le formulaire rattaché contient, par exemple, une case précochée.
  const libelle = statut === 'complet' && alertes.length > 0
    ? 'Dossier complet, avec signaux d’alerte'
    : LIBELLES_STATUT[statut]
  return {
    statut,
    libelle_statut: libelle,
    nb_pieces: applicables.length,
    nb_fournies: fournies.length,
    manquantes: manquantes.map(p => p.id),
    non_renseignees: nonRenseignees.map(p => p.id),
    alertes,
  }
}
