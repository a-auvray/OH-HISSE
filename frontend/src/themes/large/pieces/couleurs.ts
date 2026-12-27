import type { TypeSeance } from '../../../api/types'

/** La couleur de chaque type de séance, la même partout dans le thème. */
export const COULEUR_TYPE: Readonly<Record<TypeSeance, string>> = {
  force: 'var(--pavillon-force)',
  volume: 'var(--pavillon-volume)',
  poids_de_corps: 'var(--pavillon-poids-de-corps)',
  test: 'var(--pavillon-test)',
}
