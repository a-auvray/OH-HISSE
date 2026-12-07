import type { TypeSeance } from '../../api/types'

/** Les types de séance, dans l'ordre de priorité, avec leur nom affiché. */
export const TYPES_SEANCE: Record<TypeSeance, string> = {
  force: 'Force',
  volume: 'Volume',
  poids_de_corps: 'Poids de corps',
}
