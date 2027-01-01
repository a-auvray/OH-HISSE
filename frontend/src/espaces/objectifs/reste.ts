import type { ObjectifLu } from '../../api/types'

/** Le temps qui reste, en grand : « J−9 », « Jour J », « J+3 ». */
export function compteARebours(jours: number): string {
  return jours === 0 ? 'Jour J' : jours > 0 ? `J−${jours}` : `J+${-jours}`
}

/**
 * Où l'on en est de la cible : les kilos qui manquent, ou ce qu'il faut en dire ; null si rien ne l'estime.
 * « Atteinte » vient du serveur, jamais du seul niveau : il la garde quand le niveau redescend, et il la
 * refuse quand la première estimation dépassait déjà la cible (il demande alors le max de départ).
 */
export function resteAFaire(o: ObjectifLu): number | string | null {
  if (o.progression?.cible_atteinte) return 'Cible atteinte'
  if (o.progression?.depart_a_preciser) return 'Départ à préciser'
  const niveau = o.calcul?.niveau_kg ?? o.progression?.e1rm_lest_kg ?? null
  if (niveau === null) return null
  const manque = Math.round((o.valeur_cible_kg - niveau) * 10) / 10
  return manque > 0 ? manque : 'Ton niveau y est'
}

/** Le départ d'un objectif : celui que tu as indiqué, sinon la première estimation. */
export const departDe = (o: ObjectifLu): number | null => o.depart_kg ?? o.progression?.depart_kg ?? null

/** Le départ manque, ou l'estimation dépasse déjà la cible : c'est à toi de le dire. */
export const departAIndiquer = (o: ObjectifLu): boolean =>
  o.progression?.depart_a_preciser === true || departDe(o) === null
