import { Link } from 'react-router-dom'

// Mentions légales (LCEN, art. 6 III) et politique de confidentialité (RGPD, art. 13).
// Rédigées le 18/11/2026 avec le skill `privacy-policy`, d'après ce que fait le code :
// - mots de passe hachés (bcrypt, auth.js) ; session : jeton en localStorage + cookie
//   httpOnly de renouvellement ;
// - analyses effacées 12 mois après leur création (purge_at, migration 004, purge
//   quotidienne dans routes/maintenance.js) ;
// - aucun outil de mesure d'audience ni cookie publicitaire.
// L'identité de l'éditeur n'est jamais écrite en dur : elle vient des variables
// d'environnement, renseignées par l'éditeur lui-même. Tant qu'elles manquent, la page
// le dit plutôt que d'afficher une identité inventée.
// Adresse de Vercel reprise de ses pages légales : à revérifier avant publication.
// À FAIRE RELIRE PAR UN AVOCAT avant tout usage commercial : base légale de la
// prospection, transfert vers Anthropic, durées de conservation.

const E = import.meta.env
const EDITEUR = {
  nom: E.VITE_EDITEUR_NOM,
  statut: E.VITE_EDITEUR_STATUT || 'Entrepreneur individuel',
  siren: E.VITE_EDITEUR_SIREN,
  adresse: E.VITE_EDITEUR_ADRESSE,
  email: E.VITE_CONTACT_EMAIL,
}
const MISE_A_JOUR = '25 décembre 2026'

function Valeur({ v }) {
  return v ? <>{v}</> : <em style={{ color: 'var(--color-muted)' }}>information en cours de publication</em>
}

function Page({ titre, children }) {
  return (
    <div className="min-h-screen bg-page-bg">
      <main className="max-w-3xl mx-auto px-4 py-10 flex flex-col gap-6 text-text">
        <Link to="/" className="text-sm text-primary hover:underline w-fit">← Retour à l’accueil</Link>
        <h1 className="text-3xl font-bold" style={{ textWrap: 'balance' }}>{titre}</h1>
        <p className="text-sm text-muted">Dernière mise à jour : {MISE_A_JOUR}</p>
        <div className="flex flex-col gap-6 text-[15px] leading-relaxed">{children}</div>
      </main>
    </div>
  )
}

function Bloc({ titre, children }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-lg font-bold">{titre}</h2>
      {children}
    </section>
  )
}

export function MentionsLegales() {
  return (
    <Page titre="Mentions légales">
      <Bloc titre="Éditeur du site">
        <p>Nom : <Valeur v={EDITEUR.nom} /> — {EDITEUR.statut}</p>
        <p>SIREN : <Valeur v={EDITEUR.siren} /></p>
        <p>Adresse : <Valeur v={EDITEUR.adresse} /></p>
        <p>Contact : <Valeur v={EDITEUR.email} /></p>
        <p>Directeur de la publication : <Valeur v={EDITEUR.nom} /></p>
      </Bloc>
      <Bloc titre="Hébergement">
        <p>Site et application : Vercel Inc., 440 N Barranca Ave #4133, Covina, CA 91723, États-Unis — serveurs d’exécution situés à Francfort (Allemagne).</p>
        <p>Base de données : Neon, région Francfort (Allemagne).</p>
      </Bloc>
      <Bloc titre="Nature du service">
        <p>
          RegulAI est un outil d’aide au contrôle des communications commerciales. Il relève des points d’attention à partir
          des textes fournis et propose une version corrigée. RegulAI n’est pas un cabinet d’avocats : ses rapports ne
          constituent pas un avis juridique et ne remplacent pas la consultation d’un professionnel du droit.
        </p>
      </Bloc>
      <Bloc titre="Propriété intellectuelle">
        <p>Les contenus du site (textes, interface, référentiel) sont protégés. Les textes que vous analysez restent les vôtres.</p>
      </Bloc>
      <Bloc titre="Données personnelles">
        <p>Voir la <Link to="/confidentialite" className="text-primary hover:underline">politique de confidentialité</Link>.</p>
      </Bloc>
    </Page>
  )
}

export function Confidentialite() {
  return (
    <Page titre="Politique de confidentialité">
      <p>
        Cette page explique quelles données RegulAI traite, pourquoi, combien de temps, et comment exercer vos droits.
        Le responsable du traitement est l’éditeur du site (<Link to="/mentions-legales" className="text-primary hover:underline">mentions légales</Link>).
        Contact : <Valeur v={EDITEUR.email} />.
      </p>

      <Bloc titre="1. Les données traitées">
        <ul className="list-disc pl-5 flex flex-col gap-1">
          <li><strong>Votre compte</strong> : adresse email professionnelle et mot de passe, conservé sous forme chiffrée (haché) et jamais lisible en clair.</li>
          <li><strong>Les textes que vous faites contrôler</strong> : emails, SMS, pages, publicités, formulaires, scripts, et le résultat de chaque analyse. Ces textes n’ont pas besoin de contenir de données personnelles : ne collez pas de liste de contacts.</li>
          <li><strong>Votre espace</strong> : nom et logo de l’agence, noms des dossiers clients et des campagnes, dossiers de preuve (statuts déclarés, notes).</li>
          <li><strong>Données techniques</strong> : journaux de connexion et d’erreurs tenus par l’hébergeur, pour la sécurité du service.</li>
        </ul>
      </Bloc>

      <Bloc titre="2. Pourquoi, et sur quelle base">
        <ul className="list-disc pl-5 flex flex-col gap-1">
          <li>Fournir le service (analyses, rapports, historique) : exécution du contrat ou des mesures demandées avant sa conclusion (art. 6.1.b du RGPD).</li>
          <li>Sécuriser le service et prévenir les abus (limites d’usage, journaux) : intérêt légitime (art. 6.1.f).</li>
          <li>Facturation et obligations comptables : obligation légale (art. 6.1.c).</li>
          <li>Prospection commerciale par email auprès de professionnels, pour une offre en rapport avec leur fonction, à partir d’adresses professionnelles publiées : intérêt légitime, avec un moyen de s’y opposer dans chaque message.</li>
        </ul>
      </Bloc>

      <Bloc titre="3. Qui y a accès">
        <p>Vos données ne sont ni vendues ni louées. Elles sont accessibles à l’éditeur et aux prestataires techniques suivants, dans la limite de leur mission :</p>
        <ul className="list-disc pl-5 flex flex-col gap-1">
          <li><strong>Vercel</strong> : hébergement du site et de l’application, exécution à Francfort.</li>
          <li><strong>Neon</strong> : base de données, hébergée à Francfort.</li>
          <li><strong>Anthropic</strong> (États-Unis) : modèle d’IA qui analyse les textes que vous soumettez. Anthropic ne les utilise pas pour entraîner ses modèles.</li>
        </ul>
      </Bloc>

      <Bloc titre="4. Transfert hors de l’Union européenne">
        <p>
          Le texte soumis à l’analyse est transmis à Anthropic, aux États-Unis. Ce transfert est encadré par les garanties
          prévues par le RGPD (clauses contractuelles types de la Commission européenne, ou certification au cadre de
          protection des données UE–États-Unis lorsque le prestataire y adhère).
        </p>
      </Bloc>

      <Bloc titre="5. Combien de temps">
        <ul className="list-disc pl-5 flex flex-col gap-1">
          <li><strong>Analyses</strong> (texte, résultat, dossier de preuve rattaché) : effacées automatiquement 12 mois après leur création. Téléchargez les rapports que vous souhaitez garder.</li>
          <li><strong>Démonstration sans inscription</strong> : chaque visiteur a son propre espace, invisible des autres. Il est effacé avec tout son contenu au bout de 7 jours environ.</li>
          <li><strong>Compte et espace</strong> : tant que le compte existe ; effacés sur simple demande.</li>
          <li><strong>Session</strong> : le jeton de connexion est gardé dans votre navigateur ; le cookie de renouvellement expire au bout de 30 jours.</li>
          <li><strong>Données de facturation</strong> : 10 ans, comme l’exige le Code de commerce.</li>
        </ul>
      </Bloc>

      <Bloc titre="6. Cookies et stockage dans le navigateur">
        <p>
          RegulAI n’utilise ni cookie publicitaire, ni outil de mesure d’audience. Il garde dans votre navigateur ce qui est
          nécessaire au service : votre session (jeton et cookie de renouvellement) et le brouillon du texte en cours de saisie.
          Ces éléments étant strictement nécessaires, ils ne demandent pas de consentement.
        </p>
      </Bloc>

      <Bloc titre="7. Sécurité">
        <p>
          Connexions chiffrées (HTTPS), mots de passe hachés, données de chaque compte cloisonnées, limites d’usage contre
          les abus. Aucun système n’est infaillible : en cas de violation de données, les personnes concernées et la CNIL
          seront informées dans les délais prévus par le RGPD.
        </p>
      </Bloc>

      <Bloc titre="8. Vos droits">
        <p>
          Vous pouvez demander l’accès à vos données, leur rectification, leur effacement, leur portabilité, la limitation
          du traitement, ou vous opposer à la prospection, en écrivant à <Valeur v={EDITEUR.email} />. Réponse sous un mois.
          Vous pouvez aussi saisir la CNIL (<a href="https://www.cnil.fr/fr/plaintes" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">cnil.fr</a>).
        </p>
      </Bloc>

      <Bloc titre="9. Modifications">
        <p>Toute modification importante de cette politique est signalée sur cette page, avec sa date, et par email aux titulaires d’un compte.</p>
      </Bloc>
    </Page>
  )
}
