import express from 'express'
import cookieParser from 'cookie-parser'
import cors from 'cors'
import { rateLimit } from 'express-rate-limit'
import { authRouter } from './routes/auth.js'
import { analyseRouter } from './routes/analyse.js'
import { dashboardRouter } from './routes/dashboard.js'
import { billingRouter } from './routes/billing.js'
import { clientsRouter } from './routes/clients.js'
import { campagnesRouter } from './routes/campagnes.js'
import { maintenanceRouter } from './routes/maintenance.js'
import { agenceRouter } from './routes/agence.js'
import { diligenceRouter } from './routes/diligence.js'
import { assistantRouter } from './routes/assistant.js'

export const app = express()
app.set('trust proxy', 1)

const allowedOrigins = process.env.FRONTEND_URL
  ? [process.env.FRONTEND_URL]
  : [/^http:\/\/localhost:\d+$/]

app.use(cors({
  origin: allowedOrigins,
  credentials: true,
}))
// Raw body requis pour la vérification de signature du webhook Stripe
app.use('/api/billing/webhook', express.raw({ type: 'application/json' }))
// Le logo de l'agence (150 Ko max, ~200 Ko en base64) dépasse la limite de 100 Ko
// du parseur par défaut. Parseur plus large sur cette seule route, monté AVANT le
// parseur global : un corps déjà lu n'est pas réanalysé.
app.use('/api/agence', express.json({ limit: '300kb' }))
app.use(express.json())
app.use(cookieParser())

// Rate limiting — protège l'endpoint d'analyse (appels Claude coûteux)
const analyseLimiter = rateLimit({
  windowMs: 60 * 1000,         // 1 minute
  max: 20,                      // 20 analyses/min par IP
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Trop de requêtes — réessayez dans une minute.' },
  skip: () => process.env.NODE_ENV === 'test',
})

// Écritures sur les dossiers, l'identité de l'agence et les dossiers de diligence.
// Sans limite, une rafale épuisait le pool de connexions et faisait échouer les
// requêtes des autres utilisateurs de la même instance.
const ecritureLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Trop de requêtes — réessayez dans une minute.' },
  skip: (req) => process.env.NODE_ENV === 'test' || req.method === 'GET',
})

// L'assistant appelle le modèle deux fois par réécriture (rédaction, puis revérification).
const assistantLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Trop de requêtes — réessayez dans une minute.' },
  skip: (req) => process.env.NODE_ENV === 'test' || req.method === 'GET',
})

// Rate limiting global — protège toutes les routes auth
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,    // 15 minutes
  max: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Trop de tentatives — réessayez dans 15 minutes.' },
  skip: () => process.env.NODE_ENV === 'test',
})

// Health check (pas de auth, utilisé par Docker healthcheck / monitoring)
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', ts: new Date().toISOString() })
})

// Les limiteurs doivent être montés AVANT les routeurs : un routeur qui répond
// termine la requête, et un limiteur placé après ne s'exécute jamais. C'était le
// cas de analyseLimiter jusqu'au 09/10/2026 — il n'avait jamais rien limité.
app.use('/api/analyse', analyseLimiter)
app.use('/api/analyses/:id/assistant', assistantLimiter)
app.use(['/api/clients', '/api/campagnes', '/api/agence', '/api/diligence', '/api/analyses/:id/diligence', '/api/analyses/:id/version-retenue'], ecritureLimiter)
app.use('/api/auth', authLimiter, authRouter)
app.use('/api', analyseRouter)
app.use('/api', dashboardRouter)
app.use('/api', billingRouter)
app.use('/api', clientsRouter)
app.use('/api', campagnesRouter)
app.use('/api', agenceRouter)
app.use('/api', diligenceRouter)
app.use('/api', assistantRouter)
app.use('/api', maintenanceRouter)

// Sur Vercel, l'app est exportée et invoquée par api/index.js : il ne faut
// surtout pas ouvrir de port, la fonction serverless n'écoute pas elle-même.
if (process.env.NODE_ENV !== 'test' && !process.env.VERCEL) {
  const PORT = process.env.PORT || 3001
  app.listen(PORT, () => console.log(`Backend running on port ${PORT}`))
}
