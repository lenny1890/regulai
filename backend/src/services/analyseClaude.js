import Anthropic from '@anthropic-ai/sdk'
import { buildSystemPrompt, buildAssistantPrompt, PROMPT_VERSION } from './prompts.js'
import { computeScore } from './score.js'
import { resoudre, resoudreChangements } from './referentiel.js'

// Remplace ml-service/claude_client.py : le backend Node appelle Claude directement,
// il n'y a plus de service Python intermédiaire (cf. décision D1 du plan de migration).

// 4096 tokens ne suffisaient pas : un email mesuré le 08/10 en consommait déjà
// ~3 500, et un formulaire de jeu-concours a atteint la limite le 09/10. La réponse
// était coupée au milieu d'une phrase et l'utilisateur recevait une erreur.
// Le prompt fixe désormais un budget de sortie ; cette limite est une marge.
// Le 14/10, un script d'appel a consommé 6 009 tokens sur 6 144 : relevée à 8192.
const MAX_TOKENS = 8192
const MAX_INPUT_CHARS = 4000
// La fonction a un budget de 120 s (maxDuration dans vercel.json). Mesuré le 14/10 :
// ~107 tokens par seconde (6 009 tokens en 56 s). 105 s couvrent environ 8 000 tokens,
// et le délai se déclenche encore AVANT que la plateforme ne coupe la fonction. Le frontend
// reçoit alors le 503 qu'il sait afficher, et non un 504 opaque.
const TIMEOUT_MS = 105000

// Client initialisé paresseusement : en serverless on ne veut rien faire au chargement
// du module, et ANTHROPIC_API_KEY peut manquer au build sans casser l'import.
function getClient() {
  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!apiKey) {
    throw new Error('ANTHROPIC_API_KEY est manquante — impossible de démarrer')
  }
  return new Anthropic({ apiKey })
}

// Erreurs du fournisseur qui ne viennent pas du texte analysé. Le 18/11/2026, un crédit
// API épuisé faisait répondre « Erreur lors de l'analyse » (500) à chaque visiteur, sans
// que rien dans les journaux ne le distingue d'un bug.
export function classerErreurFournisseur(err) {
  const statut = err?.status
  const message = String(err?.error?.error?.message ?? err?.message ?? '')
  if (statut === 401 || statut === 403 || /credit balance|billing|api key/i.test(message)) return 'ML_INDISPONIBLE'
  if (statut === 429 || statut === 529 || /overloaded/i.test(message)) return 'ML_SATURE'
  return null
}

// Traduit une erreur d'appel en cause nommée (ML_TIMEOUT, ML_INDISPONIBLE, ML_SATURE),
// que les routes savent afficher ; une autre erreur est renvoyée telle quelle.
function erreurNommee(err) {
  if (isTimeout(err)) return new Error('ML_TIMEOUT')
  const classe = classerErreurFournisseur(err)
  if (classe === 'ML_INDISPONIBLE') {
    console.error('[analyse] ALERTE : le fournisseur refuse les appels (crédit épuisé ou clé invalide) :', err?.status, err?.message)
  }
  return classe ? new Error(classe) : err
}

function isTimeout(err) {
  return (
    err?.name === 'APIConnectionTimeoutError' ||
    err?.name === 'AbortError' ||
    err?.name === 'TimeoutError'
  )
}

// Claude encadre très souvent sa réponse d'un bloc markdown ```json ... ```
// malgré la consigne du system prompt. Ne JAMAIS retirer ce strip.
function stripMarkdownFence(raw) {
  if (!raw.startsWith('```')) return raw
  const firstNewline = raw.indexOf('\n')
  let out = firstNewline === -1 ? raw : raw.slice(firstNewline + 1)
  if (out.endsWith('```')) out = out.slice(0, out.lastIndexOf('```'))
  return out.trim()
}

/**
 * Transforme la réponse brute du modèle en objet, ou échoue avec une cause nommée.
 * Isolée de l'appel réseau pour pouvoir être testée sans appeler l'API.
 *
 * - ANALYSE_TRONQUEE : le modèle a atteint la limite de tokens. Le JSON est
 *   incomplet ; inutile de tenter de le lire, l'erreur serait trompeuse.
 * - ANALYSE_ILLISIBLE : la réponse est complète mais n'est pas du JSON valide.
 */
export function interpreterReponse(message) {
  const usage = message?.usage
  if (usage) {
    console.info(`[analyse] tokens entrée ${usage.input_tokens} (cache lu ${usage.cache_read_input_tokens ?? 0}, écrit ${usage.cache_creation_input_tokens ?? 0}) · sortie ${usage.output_tokens} / ${MAX_TOKENS} · arrêt ${message.stop_reason}`)
  }
  if (message?.stop_reason === 'max_tokens') {
    console.error('[analyse] réponse coupée à la limite de tokens')
    throw new Error('ANALYSE_TRONQUEE')
  }
  const textBlock = message?.content?.find(block => block.type === 'text')
  const raw = stripMarkdownFence((textBlock?.text ?? '').trim())
  if (!raw) {
    console.error('[analyse] réponse vide du modèle')
    throw new Error('ANALYSE_ILLISIBLE')
  }
  let result
  try {
    result = JSON.parse(raw)
  } catch (err) {
    console.error('[analyse] réponse non-JSON :', err.message, '— début :', raw.slice(0, 200))
    throw new Error('ANALYSE_ILLISIBLE')
  }
  // Un JSON valide mais qui n'est pas un objet (tableau, nombre, null) ferait
  // échouer la suite plus loin, avec une erreur 500 générique.
  if (result === null || typeof result !== 'object' || Array.isArray(result)) {
    console.error('[analyse] réponse JSON qui n\'est pas un objet — début :', raw.slice(0, 200))
    throw new Error('ANALYSE_ILLISIBLE')
  }
  return result
}

// `options.timeoutMs` : l'assistant enchaîne sa propre réponse et la revérification de la
// nouvelle version dans la même fonction (120 s au total) ; il réduit donc ce délai.
export async function analyseAvecClaude(text, channel, options = {}) {
  const client = getClient()
  const model = process.env.CLAUDE_MODEL || 'claude-sonnet-5'
  const systemPrompt = buildSystemPrompt(channel)

  // La troncature était silencieuse : une landing page de 12 000 caractères était
  // analysée au tiers et le rapport concluait sur les deux tiers non lus.
  const tronque = text.length > MAX_INPUT_CHARS

  let message
  try {
    message = await client.messages.create(
      {
        model,
        max_tokens: MAX_TOKENS,
        // Le prompt système (référentiel + consignes du canal, plusieurs milliers de tokens)
        // est identique d'un appel à l'autre pour un même canal : mis en cache, il est
        // relu à moindre coût et plus vite.
        system: [{ type: 'text', text: systemPrompt, cache_control: { type: 'ephemeral' } }],
        messages: [
          { role: 'user', content: `Analyse cette communication :\n\n${text.slice(0, MAX_INPUT_CHARS)}` },
        ],
      },
      // maxRetries: 0 — un retry ferait dépasser la durée maximale de la fonction (120 s).
      { timeout: options.timeoutMs ?? TIMEOUT_MS, maxRetries: 0 }
    )
  } catch (err) {
    throw erreurNommee(err)
  }

  const result = interpreterReponse(message)

  // ═══ VALIDATION DES RÉFÉRENCES ═══
  // Le modèle n'a renvoyé que des identifiants. C'est ici, et seulement ici, que
  // les libellés juridiques sont produits — à partir du référentiel, jamais du
  // texte généré. Un identifiant inconnu ne devient pas une référence inventée :
  // le risque est conservé, mais sans fondement affiché.
  const risquesValides = []
  const idsRejetes = []
  for (const r of result.risks ?? []) {
    const ref = r?.reference_id ? resoudre(r.reference_id) : null
    if (r?.reference_id && !ref) idsRejetes.push(r.reference_id)
    risquesValides.push({
      // Identifiant du fondement : permet au dossier de diligence de rattacher les
      // signaux d'un formulaire sans dépendre du libellé de la citation.
      reference_id: ref ? r.reference_id : null,
      severity: r?.severity ?? 'medium',
      title: r?.title ?? '',
      why: r?.why ?? '',
      texte_incrimine: r?.texte_incrimine ?? null,
      // Renseignés depuis le référentiel, ou vides si aucun fondement rattaché.
      domain: ref?.domaine ?? '',
      article: ref?.citation ?? null,
      article_objet: ref?.objet ?? null,
      sanction: ref?.sanction_plafond ?? null,
      sanction_realiste: ref?.sanction_realiste ?? null,
      source_url: ref?.source_url ?? null,
      // 'haute' | 'a_verifier' | 'sans_fondement'
      certitude: ref?.certitude ?? 'sans_fondement',
      fondement_rattache: Boolean(ref),
    })
  }
  if (idsRejetes.length > 0) {
    console.warn('[referentiel] identifiants rejetés (hors catalogue) :', idsRejetes.join(', '))
  }
  result.risks = risquesValides
  // Même règle pour « ce qu'on a changé » : la source vient du référentiel, jamais du texte généré.
  result.changements = result.corrected_text ? resoudreChangements(result.changements) : []

  // Écrase le score annoncé par Claude par notre grille déterministe.
  // corrected_version_possible est passé à la grille : un texte structurellement
  // illicite voit son score plafonné, aucune correction rédactionnelle ne le sauve.
  const { score, band, bandLabel, publiable, breakdown, warnings } = computeScore(
    risquesValides,
    { correctedVersionPossible: result.corrected_version_possible !== false }
  )
  result.score = score
  result.score_breakdown = breakdown
  result.band = band
  result.band_label = bandLabel
  result.publiable = publiable
  // Conservé pour le frontend, qui lit encore `compliant`.
  result.compliant = publiable
  result.prompt_version = PROMPT_VERSION
  result.references_rejetees = idsRejetes.length
  result.texte_tronque = tronque

  if (warnings.length > 0) {
    result.score_warnings = warnings
    console.warn('[score] anomalies de classification :', warnings.join(' | '))
  }
  return result
}

// ═══ ASSISTANT DE L'ÉCRAN DE RÉSULTAT ═══
// Une réponse courte : la version complète d'un message de 4 000 caractères tient
// largement dans 4 096 tokens. 40 s laissent à la revérification qui suit le reste
// du budget de la fonction (120 s).
const ASSISTANT_MAX_TOKENS = 4096
const ASSISTANT_TIMEOUT_MS = 40000

/**
 * @param canal     canal de l'analyse (catalogue du prompt système, mis en cache)
 * @param contexte  texte préparé par la route : message d'origine, version actuelle,
 *                  points relevés, questions au client, derniers échanges et demande
 * @returns l'objet JSON du modèle, non validé : { type, texte, version, reference_ids }
 */
export async function assistantAvecClaude(canal, contexte) {
  const client = getClient()
  const model = process.env.CLAUDE_MODEL || 'claude-sonnet-5'
  let message
  try {
    message = await client.messages.create(
      {
        model,
        max_tokens: ASSISTANT_MAX_TOKENS,
        system: [{ type: 'text', text: buildAssistantPrompt(canal), cache_control: { type: 'ephemeral' } }],
        messages: [{ role: 'user', content: contexte }],
      },
      { timeout: ASSISTANT_TIMEOUT_MS, maxRetries: 0 }
    )
  } catch (err) {
    throw erreurNommee(err)
  }
  return interpreterReponse(message)
}
