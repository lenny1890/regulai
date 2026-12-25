// Point d'entrée unique de la fonction Vercel.
// vercel.json réécrit /api/* vers ce handler ; l'app Express reçoit l'URL
// d'origine et son propre routage (/api/auth, /api/analyse, ...) s'applique.
import { app } from '../backend/src/server.js'

export default app
