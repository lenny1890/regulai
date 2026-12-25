# RegulAI

RegulAI contrôle les communications commerciales (email, SMS, page, publicité, script d'appel, formulaire) avant leur envoi. Pour chaque texte, l'outil relève les points d'attention, cite le texte de loi concerné et propose une version corrigée.

Démo : https://regulai-five.vercel.app (sans inscription)

RegulAI est une aide au contrôle, pas un avis juridique.

## Fonctionnement

- **Fondements en liste fermée.** Le modèle choisit parmi les références de `backend/src/services/referentiel.js`. Il ne peut pas inventer un article de loi.
- **Questions plutôt que conclusions.** Ce que le texte ne montre pas (prix des 30 derniers jours, origine d'un fichier) devient une question à poser au client.
- **Rapport PDF** par message ou par campagne.

## Technique

| Partie | Outils |
|---|---|
| Interface | React, Vite, Tailwind |
| Serveur | Node.js, Express |
| Analyse | API Claude (Anthropic) |
| Base | PostgreSQL |
| Hébergement | Vercel, avec une base Neon |

Projet codé avec l'aide de Claude Code.

## Lancer en local

Il faut Node.js 20 ou plus, Docker et une clé API Anthropic.

```bash
docker compose up -d postgres
npm install && npm install --prefix backend && npm install --prefix frontend
cp backend/.env.example backend/.env   # puis remplir les valeurs
npm run migrate
npm run dev
```

L'application s'ouvre sur http://localhost:5173. La base de `docker-compose.yml` écoute sur le port 5434.

## Tests

```bash
npm run test:backend
```

Les tests ont besoin d'une base PostgreSQL migrée. Ils n'appellent pas l'API Claude.
