// Chaîne vide par défaut : frontend et API sont sur le même domaine Vercel,
// fetch('/api/...') tape donc le même origin. `??` et non `||` pour que
// VITE_BACKEND_URL='' reste une valeur valide (et non un repli).
const BASE = import.meta.env.VITE_BACKEND_URL ?? ''

let accessToken = localStorage.getItem('accessToken') || null

export function setToken(t) {
  accessToken = t
  if (t) localStorage.setItem('accessToken', t)
  else localStorage.removeItem('accessToken')
}

export function getToken() {
  return accessToken
}

export async function login(email, password) {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST', credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.error || 'Identifiants invalides')
  setToken(data.accessToken)
  return data
}

export async function register(email, password) {
  const res = await fetch(`${BASE}/api/auth/register`, {
    method: 'POST', credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.error || 'Erreur lors de la création du compte')
  setToken(data.accessToken)
  return data
}

export function logout() {
  setToken(null)
  localStorage.removeItem('accessToken')
}

let _ensureAuthPromise = null
export async function ensureAuth() {
  if (accessToken) return
  if (_ensureAuthPromise) return _ensureAuthPromise
  _ensureAuthPromise = (async () => {
    // 1. Session existante : le cookie de refresh suffit.
    try {
      const refresh = await fetch(`${BASE}/api/auth/refresh`, { method: 'POST', credentials: 'include' })
      if (refresh.ok) {
        const { accessToken: t } = await refresh.json()
        setToken(t)
        return
      }
    } catch { /* on tente la session d'essai ci-dessous */ }

    // 2. Premier passage : on ouvre une session d'essai. Le visiteur qui clique
    // sur « Essayer » doit pouvoir analyser un texte tout de suite, sans compte.
    try {
      const demo = await fetch(`${BASE}/api/auth/demo`, { method: 'POST', credentials: 'include' })
      if (demo.ok) {
        const { accessToken: t } = await demo.json()
        setToken(t)
      }
    } catch { /* ignore : AuthGuard affichera l'erreur */ }
  })()
  await _ensureAuthPromise
  _ensureAuthPromise = null
}

async function authFetch(path, options = {}, retried = false) {
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...options.headers,
    },
  })

  if (res.status === 401 && !retried) {
    const refresh = await fetch(`${BASE}/api/auth/refresh`, { method: 'POST', credentials: 'include' })
    if (refresh.ok) {
      const { accessToken: newToken } = await refresh.json()
      setToken(newToken)
      return authFetch(path, options, true)
    }
    setToken(null)
    return new Response(null, { status: 401 })
  }
  return res
}

export const api = {
  analyse: (text, channel, clientId = null, campagneId = null) =>
    authFetch('/api/analyse', {
      method: 'POST',
      body: JSON.stringify({
        text, channel,
        ...(clientId ? { client_id: clientId } : {}),
        ...(campagneId ? { campagne_id: campagneId } : {}),
      }),
    }),

  checkDuplicate: (textHash) =>
    authFetch('/api/analyse/check-duplicate', { method: 'POST', body: JSON.stringify({ text_hash: textHash }) }),

  approveAnalysis: (id) =>
    authFetch(`/api/analyses/${id}/approve`, { method: 'POST' }),

  // clientId : un identifiant de dossier, 'aucun' pour les analyses sans dossier,
  // ou rien pour tout l'historique.
  getAnalyses: (clientId) =>
    authFetch(clientId ? `/api/analyses?client_id=${encodeURIComponent(clientId)}` : '/api/analyses'),

  // Dossiers clients
  getClients: () => authFetch('/api/clients'),
  createClient: (nom) => authFetch('/api/clients', { method: 'POST', body: JSON.stringify({ nom }) }),
  renameClient: (id, nom) =>
    authFetch(`/api/clients/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ nom }) }),
  deleteClient: (id) => authFetch(`/api/clients/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  // Campagnes : plusieurs messages d'un même client, un seul rapport.
  // clientId : un identifiant de dossier, 'aucun' pour les campagnes sans dossier, ou rien pour toutes.
  getCampagnes: (clientId) =>
    authFetch(clientId ? `/api/campagnes?client_id=${encodeURIComponent(clientId)}` : '/api/campagnes'),
  createCampagne: (nom, clientId = null) =>
    authFetch('/api/campagnes', { method: 'POST', body: JSON.stringify({ nom, ...(clientId ? { client_id: clientId } : {}) }) }),
  renameCampagne: (id, nom) =>
    authFetch(`/api/campagnes/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ nom }) }),
  deleteCampagne: (id) => authFetch(`/api/campagnes/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  getCampagne: (id) => authFetch(`/api/campagnes/${encodeURIComponent(id)}`),

  // Identité de l'agence (nom et logo des rapports)
  getAgence: () => authFetch('/api/agence'),
  updateAgence: (champs) => authFetch('/api/agence', { method: 'PUT', body: JSON.stringify(champs) }),

  getAnalysis: (id) => authFetch(`/api/analyses/${id}`),

  // Assistant de l'écran de résultat, et version retenue pour le rapport
  getAssistant: (id) => authFetch(`/api/analyses/${encodeURIComponent(id)}/assistant`),
  envoyerAssistant: (id, message) =>
    authFetch(`/api/analyses/${encodeURIComponent(id)}/assistant`, { method: 'POST', body: JSON.stringify({ message }) }),
  // echangeId : l'identifiant d'une réécriture revérifiée, ou null pour revenir à la version corrigée.
  choisirVersion: (id, echangeId) =>
    authFetch(`/api/analyses/${encodeURIComponent(id)}/version-retenue`, { method: 'POST', body: JSON.stringify({ echange_id: echangeId }) }),

  // Dossier de diligence d'une campagne
  getGrilleDiligence: () => authFetch('/api/diligence/grille'),
  getDiligence: (id) => authFetch(`/api/analyses/${encodeURIComponent(id)}/diligence`),
  saveDiligence: (id, body) =>
    authFetch(`/api/analyses/${encodeURIComponent(id)}/diligence`, { method: 'PUT', body: JSON.stringify(body) }),
  // Calcule sans rien enregistrer : c'est la route du compte de démonstration.
  evaluerDiligence: (body) =>
    authFetch('/api/diligence/evaluer', { method: 'POST', body: JSON.stringify(body) }),
  marquerAlerteEnvoyee: (id) =>
    authFetch(`/api/analyses/${encodeURIComponent(id)}/diligence/alerte`, { method: 'POST' }),
  enregistrerDecision: (id, decision, note) =>
    authFetch(`/api/analyses/${encodeURIComponent(id)}/diligence/decision`, {
      method: 'POST',
      body: JSON.stringify({ decision, note }),
    }),

  getDashboard: () => authFetch('/api/dashboard'),

  getTemplates: () => authFetch('/api/templates'),

  // Billing
  getBillingStatus: () => authFetch('/api/billing/status'),

  createCheckout: (plan) =>
    authFetch('/api/billing/checkout', { method: 'POST', body: JSON.stringify({ plan }) }),

  openBillingPortal: () =>
    authFetch('/api/billing/portal', { method: 'POST' }),
}
