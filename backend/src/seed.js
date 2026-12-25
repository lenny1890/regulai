// Seed du compte de démo : crée l'utilisateur et 3 analyses d'exemple réalistes
// pour que le Dashboard et l'historique ne soient pas vides pendant la démo.
// Idempotent : ré-exécutable sans créer de doublon.
//
// Usage : DEMO_PASSWORD='...' npm run seed
import { createHash } from 'crypto'
import bcrypt from 'bcryptjs'
import { pool } from './db.js'
import { computeScore } from './services/score.js'
import { resoudre } from './services/referentiel.js'
import { PROMPT_VERSION } from './services/prompts.js'

const DEMO_EMAIL = (process.env.DEMO_EMAIL || 'demo@regulai.fr').toLowerCase().trim()
const DEMO_PASSWORD = process.env.DEMO_PASSWORD
const DEMO_PLAN = 'business'  // quota illimité : le compte est partagé par tous les visiteurs

// Les scores ne sont pas écrits en dur : ils sont recalculés par la même grille
// que la production, pour rester cohérents avec ce que produit une vraie analyse.
const SEED_ANALYSES = [
  {
    channel: 'email',
    client: 'MaBoutique',
    campagne: 'Black Friday 2026',
    daysAgo: 12,
    input_text:
      "Objet : OFFRE EXCLUSIVE -70% — DERNIÈRES HEURES !\n\n" +
      "Bonjour,\n\nProfitez dès maintenant de -70% sur l'intégralité de notre catalogue. " +
      "Offre réservée à nos meilleurs clients, valable jusqu'à épuisement. " +
      "Nous avons sélectionné cette offre pour vous grâce à votre historique d'achat et à votre navigation sur le site.\n\n" +
      "Commandez sans attendre — résultats garantis ou remboursés.\n\nL'équipe MaBoutique",
    headline: '4 points de non-conformité — publication risquée',
    confidence_analyse: 0.91,
    corrected_version_possible: true,
    risks: [
      {
        severity: 'high',
        title: 'Profilage sans information ni base légale',
        why: "L'email indique explicitement un ciblage fondé sur l'historique d'achat et la navigation, sans informer la personne du traitement ni mentionner de base légale.",
        reference_id: 'rgpd-6',
      },
      {
        severity: 'high',
        title: 'Réduction annoncée sans prix de référence',
        why: "Un -70% affiché sans indiquer le prix antérieur de référence constitue une annonce de réduction de prix irrégulière, susceptible d'être qualifiée de pratique commerciale trompeuse.",
        reference_id: 'conso-L112-1-1',
      },
      {
        severity: 'medium',
        title: 'Absence de lien de désabonnement',
        why: "Toute prospection commerciale par email doit offrir un moyen simple et gratuit de s'opposer à la réception de nouveaux messages, présent dans chaque envoi.",
        sanction: 'Amende administrative jusqu’à 20M€ ou 4% du CA mondial',
        reference_id: 'cpce-L34-5',
      },
      {
        severity: 'medium',
        title: "Identification de l'annonceur incomplète",
        why: "Le message ne permet pas d'identifier clairement la personne pour le compte de laquelle la communication est émise, ni de la contacter.",
        reference_id: 'lcen-20',
      },
    ],
    sanctions: [
      { type: 'Amende administrative', legal_basis: 'Art. 83 RGPD', magnitude: "Jusqu'à 20M€ ou 4% du CA mondial" },
      { type: 'Amende pénale', legal_basis: 'Art. L132-2 Code de la consommation', magnitude: "Jusqu'à 300 000 €" },
    ],
    modifications: [
      'Ajout du prix de référence barré à côté du pourcentage de réduction',
      "Ajout d'une date de fin d'offre explicite",
      'Ajout du lien de désabonnement en pied de message',
      "Ajout des mentions d'identification de l'annonceur et du renvoi à la politique de confidentialité",
      'Suppression de la mention « résultats garantis »',
    ],
    unfixable_reasons: null,
    recommendations: [
      {
        action: 'Afficher le prix de référence à côté de toute annonce de réduction',
        justification: "L'omission du prix antérieur est le motif de sanction DGCCRF le plus fréquent sur les campagnes promotionnelles.",
        priority: 'high',
      },
      {
        action: "Documenter la base légale du profilage et l'exposer dans la politique de confidentialité",
        justification: 'Le ciblage comportemental annoncé dans le message doit être couvert par une base légale identifiée et portée à la connaissance de la personne.',
        priority: 'high',
      },
      {
        action: 'Intégrer systématiquement un lien de désabonnement au gabarit email',
        justification: "Le contrôle est immédiat et l'absence de lien constitue un manquement caractérisé.",
        priority: 'medium',
      },
    ],
    corrected_text:
      "Objet : Notre sélection à -70% — jusqu'au 30 septembre\n\n" +
      "Bonjour,\n\nDu 15 au 30 septembre 2026, profitez de -70% sur une sélection de produits : " +
      "par exemple notre sac cabas à 29,90 € au lieu de 99,90 € (prix de référence pratiqué les 30 derniers jours). " +
      "Offre dans la limite des stocks disponibles, non cumulable.\n\n" +
      "Vous recevez cet email car vous êtes client de MaBoutique. Nous personnalisons nos offres à partir de votre historique d'achat ; " +
      "vous pouvez vous y opposer à tout moment et consulter le détail de ce traitement dans notre politique de confidentialité.\n\n" +
      "MaBoutique SAS — 12 rue des Lilas, 75011 Paris — RCS Paris 123 456 789 — contact@maboutique.fr\n" +
      "Se désabonner : [lien de désabonnement]",
  },
  {
    channel: 'sms',
    client: 'MaBoutique',
    campagne: 'Black Friday 2026',
    daysAgo: 5,
    input_text:
      "MaBoutique : -30% ce week-end sur tout le site ! Profitez-en vite : maboutique.fr/promo. Offre limitée.",
    headline: '4 points mineurs à corriger — diffusion possible après retouche',
    confidence_analyse: 0.54,
    corrected_version_possible: true,
    risks: [
      {
        severity: 'medium',
        title: 'Absence de mécanisme STOP',
        why: "Un SMS de prospection doit permettre au destinataire de s'opposer gratuitement aux envois ultérieurs, classiquement via un « STOP » vers un numéro court.",
        reference_id: 'cpce-L34-5',
      },
      {
        severity: 'medium',
        title: "Périmètre et dates de l'offre imprécis",
        why: "« Ce week-end » et « sur tout le site » ne permettent pas de déterminer la durée exacte ni l'assiette réelle de la remise.",
        reference_id: 'conso-L121-3',
      },
      {
        severity: 'low',
        title: "Identification de l'annonceur réduite au nom commercial",
        why: "Le nom commercial seul ne suffit pas toujours à identifier l'émetteur ; le lien doit renvoyer vers une page portant les mentions légales complètes.",
        reference_id: 'lcen-20',
      },
      {
        severity: 'low',
        title: 'Caractère publicitaire non explicite',
        why: "L'identification du message comme communication commerciale doit être immédiate pour le destinataire.",
        sanction: 'Demande de cessation de diffusion',
        reference_id: 'arpp-deonto',
      },
    ],
    sanctions: [
      { type: 'Mise en demeure', legal_basis: 'Art. 20 loi Informatique et Libertés', magnitude: 'Injonction de mise en conformité sous délai' },
    ],
    modifications: [
      'Ajout du « STOP au 36111 »',
      "Remplacement de « ce week-end » par les dates exactes de l'offre",
      "Précision de l'assiette de la remise",
    ],
    unfixable_reasons: null,
    recommendations: [
      {
        action: 'Ajouter la mention STOP au gabarit SMS de toutes les campagnes',
        justification: "C'est le manquement le plus simple à constater et le plus systématiquement relevé par la CNIL.",
        priority: 'high',
      },
      {
        action: 'Remplacer les durées relatives par des dates calendaires',
        justification: "Une durée relative rend l'offre invérifiable a posteriori en cas de contrôle.",
        priority: 'medium',
      },
    ],
    corrected_text:
      "MaBoutique : -30% du 19 au 21 septembre sur une sélection de produits : maboutique.fr/promo. " +
      "Offre non cumulable, dans la limite des stocks. Publicité. STOP au 36111",
  },
  {
    channel: 'landing',
    client: 'Éditeur de logiciel',
    daysAgo: 1,
    is_approved: true,
    input_text:
      "Pilotez votre conformité en un seul endroit\n\n" +
      "RegulAI analyse vos communications commerciales et signale les manquements au RGPD, au Code de la consommation et aux recommandations ARPP avant publication.\n\n" +
      "Essai gratuit de 14 jours, sans carte bancaire. Sans engagement, résiliable à tout moment depuis votre espace client. " +
      "Tarifs à partir de 39 € HT/mois.\n\n" +
      "Les données que vous soumettez sont traitées pour la seule finalité d'analyse de conformité, hébergées dans l'Union européenne " +
      "et conservées 12 mois. Vous disposez d'un droit d'accès, de rectification et d'effacement : privacy@regulai.fr. " +
      "Détail dans notre politique de confidentialité.\n\n" +
      "RegulAI SAS — 12 rue des Lilas, 75011 Paris — RCS Paris 987 654 321",
    headline: 'Aucune non-conformité majeure — publication possible',
    confidence_analyse: 0.07,
    corrected_version_possible: true,
    risks: [
      {
        severity: 'low',
        title: 'Durée de conservation annoncée sans justification',
        why: "La durée de 12 mois est bien indiquée, mais le critère qui la détermine n'est pas explicité dans la page.",
        reference_id: 'rgpd-13',
      },
      {
        severity: 'low',
        title: 'Conditions de l’essai gratuit en petits caractères',
        why: "Les conditions de l'essai sont présentes et exactes, mais leur lisibilité pourrait être renforcée pour respecter l'exigence de clarté.",
        sanction: 'Demande de modification de la présentation',
        reference_id: 'arpp-deonto',
      },
    ],
    sanctions: [],
    modifications: [],
    unfixable_reasons: null,
    recommendations: [
      {
        action: 'Expliciter le critère de détermination de la durée de conservation',
        justification: "L'information sur la durée doit être accompagnée des critères qui l'ont fixée.",
        priority: 'low',
      },
      {
        action: "Remonter les conditions de l'essai gratuit au même niveau typographique que l'offre",
        justification: "Une condition substantielle ne doit pas être reléguée dans une mention moins lisible que l'accroche.",
        priority: 'low',
      },
    ],
    corrected_text: null,
  },
]

async function seed() {
  if (!DEMO_PASSWORD) {
    throw new Error(
      "DEMO_PASSWORD n'est pas définie — refus de créer le compte de démo avec un mot de passe par défaut."
    )
  }
  if (DEMO_PASSWORD.length < 8) {
    throw new Error('DEMO_PASSWORD doit faire au moins 8 caractères.')
  }

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12)

  // Idempotent : ré-exécuter met simplement le mot de passe et le plan à jour.
  const userResult = await pool.query(
    `INSERT INTO users (email, password_hash, plan)
     VALUES ($1, $2, $3)
     ON CONFLICT (email)
     DO UPDATE SET password_hash = EXCLUDED.password_hash, plan = EXCLUDED.plan
     RETURNING id`,
    [DEMO_EMAIL, passwordHash, DEMO_PLAN]
  )
  const userId = userResult.rows[0].id
  console.log(`[seed] compte de démo prêt : ${DEMO_EMAIL}`)

  // Nom d'agence de démonstration, pour que les rapports téléchargés montrent la
  // présentation « à l'identité de l'agence ». Le compte de démo ne peut pas le
  // modifier depuis l'interface (il est partagé par tous les visiteurs).
  await pool.query("UPDATE users SET agence_nom = COALESCE(agence_nom, 'Agence Démo') WHERE id = $1", [userId])

  // Dossier client, créé à la demande (idempotent).
  const dossiers = new Map()
  async function dossier(nom) {
    if (!nom) return null
    if (dossiers.has(nom)) return dossiers.get(nom)
    const existant = await pool.query('SELECT id FROM clients WHERE user_id = $1 AND nom = $2', [userId, nom])
    const id = existant.rows[0]?.id
      ?? (await pool.query('INSERT INTO clients (user_id, nom) VALUES ($1, $2) RETURNING id', [userId, nom])).rows[0].id
    dossiers.set(nom, id)
    return id
  }

  // Campagne de démonstration, créée à la demande (idempotent) dans le dossier du client.
  const campagnes = new Map()
  async function campagne(nom, clientId) {
    if (!nom) return null
    if (campagnes.has(nom)) return campagnes.get(nom)
    const existante = await pool.query('SELECT id FROM campagnes WHERE user_id = $1 AND nom = $2', [userId, nom])
    const id = existante.rows[0]?.id
      ?? (await pool.query('INSERT INTO campagnes (user_id, client_id, nom) VALUES ($1, $2, $3) RETURNING id', [userId, clientId, nom])).rows[0].id
    campagnes.set(nom, id)
    return id
  }

  let inserted = 0
  for (const a of SEED_ANALYSES) {
    const textHash = createHash('sha256').update(a.input_text.trim()).digest('hex')

    const existing = await pool.query(
      'SELECT 1 FROM analyses WHERE user_id = $1 AND text_hash = $2',
      [userId, textHash]
    )
    const clientId = await dossier(a.client)
    const campagneId = await campagne(a.campagne, clientId)
    if (existing.rows.length > 0) {
      // Analyse déjà présente : on la range dans son dossier si elle n'en a pas.
      await pool.query(
        'UPDATE analyses SET client_id = $1 WHERE user_id = $2 AND text_hash = $3 AND client_id IS NULL',
        [clientId, userId, textHash]
      )
      // Même principe pour la campagne : on rattache sans écraser un rangement existant.
      await pool.query(
        'UPDATE analyses SET campagne_id = $1 WHERE user_id = $2 AND text_hash = $3 AND campagne_id IS NULL',
        [campagneId, userId, textHash]
      )
      console.log(`[seed] skip  ${a.channel} (déjà présente, rangée dans « ${a.client} »)`)
      continue
    }

    // Même chemin que la production : le référentiel produit domaine, citation
    // et sanctions. Si un identifiant du seed sortait du catalogue, on le saurait.
    const risks = a.risks.map(r => {
      const ref = resoudre(r.reference_id)
      if (!ref) throw new Error(`[seed] reference_id inconnu : ${r.reference_id}`)
      return {
        severity: r.severity,
        title: r.title,
        why: r.why,
        texte_incrimine: r.texte_incrimine ?? null,
        domain: ref.domaine,
        article: ref.citation,
        article_objet: ref.objet,
        sanction: ref.sanction_plafond,
        sanction_realiste: ref.sanction_realiste,
        source_url: ref.source_url,
        certitude: ref.certitude,
        fondement_rattache: true,
      }
    })
    const { score } = computeScore(risks)
    await pool.query(
      `INSERT INTO analyses
        (user_id, channel, input_text, score, confidence_analyse, prompt_version, risks_json,
         corrected_text, headline, corrected_version_possible, unfixable_reasons, recommendations,
         sanctions, modifications, text_hash, is_approved, client_id, campagne_id, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18, NOW() - ($19 || ' days')::interval)`,
      [
        userId,
        a.channel,
        a.input_text,
        score,
        a.confidence_analyse ?? null,
        PROMPT_VERSION,
        JSON.stringify(risks),
        a.corrected_text,
        a.headline,
        a.corrected_version_possible,
        JSON.stringify(a.unfixable_reasons),
        JSON.stringify(a.recommendations),
        // Les sanctions sont portées par chaque risque depuis le référentiel.
        JSON.stringify([]),
        JSON.stringify(a.modifications),
        textHash,
        a.is_approved ?? false,
        clientId,
        campagneId,
        String(a.daysAgo),
      ]
    )
    inserted++
    console.log(`[seed] apply ${a.channel} — score ${score}`)
  }

  // Le compteur de quota doit refléter l'historique affiché.
  await pool.query(
    `UPDATE users SET analyses_count_month = (
       SELECT COUNT(*) FROM analyses
       WHERE user_id = $1 AND created_at > date_trunc('month', NOW())
     ) WHERE id = $1`,
    [userId]
  )

  console.log(`[seed] done — ${inserted} analyse(s) insérée(s)`)
}

seed()
  .catch(err => {
    console.error('[seed] error:', err.message)
    process.exitCode = 1
  })
  .finally(() => pool.end())
