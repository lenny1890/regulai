// Erreurs nommées du moteur (services/analyseClaude.js), et ce que l'utilisateur en lit.
// Partagé par l'analyse et l'assistant : un même incident doit se lire de la même façon.
const ERREURS = {
  ML_TIMEOUT: [503, "Service d'analyse temporairement indisponible"],
  ML_SATURE: [503, "Le service d'analyse est très sollicité. Réessayez dans une minute."],
  ML_INDISPONIBLE: [503, "Le service d'analyse est momentanément indisponible. Réessayez un peu plus tard."],
  ANALYSE_TRONQUEE: [502, "L'analyse de ce texte était trop longue et a été interrompue. Essayez de le découper en plusieurs parties."],
  ANALYSE_ILLISIBLE: [502, "Le service d'analyse a renvoyé une réponse inexploitable. Réessayez."],
}

/** Répond pour une erreur nommée du moteur ; renvoie false si l'erreur n'en est pas une. */
export function repondreErreurModele(err, res) {
  const e = ERREURS[err?.message]
  if (!e) return false
  res.status(e[0]).json({ error: e[1] })
  return true
}
