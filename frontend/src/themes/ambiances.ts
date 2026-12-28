/*
 * Le ciel du décor, au choix (thème Le large). Seul le paysage change : les chiffres, la marée, l'heure et le
 * drapeau de baignade restent ceux d'Ouistreham, maintenant.
 */

export type Ciel = 'direct' | 'beau' | 'coucher' | 'tempete' | 'nuit' | 'brume'

export const CIELS: readonly { id: Ciel; nom: string }[] = [
  { id: 'direct', nom: 'En direct' },
  { id: 'beau', nom: 'Grand beau' },
  { id: 'coucher', nom: 'Coucher de soleil' },
  { id: 'tempete', nom: 'Tempête' },
  { id: 'nuit', nom: 'Nuit étoilée' },
  { id: 'brume', nom: 'Brume du matin' },
]

/** Le ciel mémorisé ; une valeur inconnue ou d'une autre version revient au vrai ciel. */
export const lireCiel = (valeur: unknown): Ciel => CIELS.find((c) => c.id === valeur)?.id ?? 'direct'
