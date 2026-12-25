// Un identifiant non UUID transmis à PostgreSQL déclenche une erreur de syntaxe,
// donc un 500. On le refuse en amont avec un 400 explicite.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function estUuid(valeur) {
  return typeof valeur === 'string' && UUID.test(valeur)
}

export function nomPropre(valeur, max = 80) {
  if (typeof valeur !== 'string') return null
  // Les caractères de contrôle n'ont rien à faire dans un nom affiché et imprimé.
  const n = valeur.replace(/[\u0000-\u001f\u007f]/g, '').trim()
  return n.length >= 1 && n.length <= max ? n : null
}
