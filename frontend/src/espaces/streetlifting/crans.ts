import { DUREE_MAX, RPE_POSSIBLES } from './formulaire'

/** Un cran de plus ou de moins, écrit comme le champ l'attend. `null` : on est au bout. */
export function cranSuivant(
  champ: 'reps' | 'lest' | 'rpe' | 'duree',
  valeur: string,
  sens: 1 | -1,
  prevu: number | null | undefined,
): string | null {
  const actuel = Number(valeur.replace(',', '.'))
  // Champ vide : le premier appui pose ce qui était prévu, sinon un point de départ.
  const vide = valeur.trim() === '' || Number.isNaN(actuel)
  if (champ === 'rpe') {
    if (vide) return String(prevu ?? 8)
    const rang = RPE_POSSIBLES.indexOf(actuel) + sens
    return RPE_POSSIBLES[rang] === undefined ? null : String(RPE_POSSIBLES[rang])
  }
  if (champ === 'duree') {
    const secondes = vide ? (prevu ?? 10) : Math.min(DUREE_MAX, Math.max(1, Math.round(actuel) + sens))
    return !vide && secondes === actuel ? null : String(secondes)
  }
  if (vide) return String(prevu ?? (champ === 'reps' ? 1 : 0))
  const pas = champ === 'reps' ? 1 : 2.5
  const suivant = Math.max(0, Math.round((actuel + sens * pas) * 100) / 100)
  return suivant === actuel ? null : String(suivant)
}
