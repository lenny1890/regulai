// Verdict et version retenue d'une analyse, tels que l'API les renvoie.
//
// La règle du verdict est celle de l'interface (frontend/src/lib/glossaire.js) : le
// serveur l'importe plutôt que de la recopier, pour que l'écran, les listes et les
// rapports ne puissent pas dire deux choses différentes d'une même analyse.
import { verdictDe } from '../../../frontend/src/lib/glossaire.js'

export { verdictDe }

// Même règle en SQL, pour les comptes du tableau de bord et le message le plus exposé
// d'une campagne. `a` est l'alias de la table analyses.
export const SQL_VERDICT = `COALESCE(a.verdict, CASE
    WHEN a.corrected_version_possible = false THEN 'revoir'
    WHEN jsonb_typeof(a.risks_json) = 'array' AND jsonb_array_length(a.risks_json) > 0 THEN 'corriger'
    ELSE 'rien' END)`

// Jointure de la version retenue. L'échange doit appartenir au même compte ET à la même
// analyse : une colonne corrompue ne fait jamais lire la version d'un autre message.
export const JOINTURE_VERSION_RETENUE = `LEFT JOIN assistant_echanges vr
      ON vr.id = a.version_retenue_echange_id AND vr.user_id = a.user_id
     AND vr.analyse_id = a.id AND vr.type = 'reecriture' AND vr.role = 'assistant'`
export const COLONNES_VERSION_RETENUE = 'vr.version_json AS version_retenue_json'

/** Ligne d'analyse (SELECT a.*, + COLONNES_VERSION_RETENUE) vers la forme de l'API. */
export function formaterAnalyse(ligne) {
  const { version_retenue_json: v, ...reste } = ligne
  return {
    ...reste,
    verdict: verdictDe(ligne),
    version_retenue: v && reste.version_retenue_echange_id ? { echange_id: reste.version_retenue_echange_id, ...v } : null,
  }
}
