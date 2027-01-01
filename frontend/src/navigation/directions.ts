import { ESPACES, type Direction } from '../espaces/espaces'

export const OPPOSE: Record<Direction, Direction> = {
  haut: 'bas',
  bas: 'haut',
  gauche: 'droite',
  droite: 'gauche',
}

/**
 * Sens du déplacement entre deux pages, vu comme une caméra qui survole la
 * croix : de l'accueil vers Marine (à droite), on part à droite ; de Marine
 * vers l'accueil, on revient à gauche.
 */
export function sensDuTrajet(depuis: string, vers: string): Direction | null {
  const cible = ESPACES.find((e) => e.chemin === vers)
  if (cible && depuis === '/') return cible.direction
  const origine = ESPACES.find((e) => e.chemin === depuis)
  if (origine && vers === '/') return OPPOSE[origine.direction]
  if (origine && cible) return cible.direction
  return null
}

/** Espace d'une adresse : « /streetlifting/calendrier » → « /streetlifting ». */
export function racine(chemin: string): string {
  const segment = chemin.split('/')[1]
  return segment ? `/${segment}` : '/'
}
