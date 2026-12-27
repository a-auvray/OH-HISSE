import { useEffect } from 'react'

import type { Lieu } from '../monde/monde'

/** Haut sur la coque : de l'acier partout, sans la ligne de flottaison. */
export const FLANC = [2.6, -0.68] as const

/**
 * Le compte, les succès et les classements ne sont dans aucun espace, mais au large on est toujours
 * quelque part : ils ont leur mouillage. La coque de la page a déjà mis le cap sur l'accueil, on le corrige
 * juste après elle. Le monde n'est lu qu'ici, et seulement si le thème est en place : il n'entre pas dans
 * les pages communes.
 */
export function useEscale(
  actif: boolean,
  lieu: Lieu,
  voile: number,
  coque?: readonly [number, number],
): void {
  const [x, y] = coque ?? []
  useEffect(() => {
    if (!actif) return
    let parti = false
    void import('../monde/monde').then(({ monde }) => {
      if (!parti) monde.aller(lieu, { voile, coque: x === undefined || y === undefined ? undefined : [x, y] })
    })
    return () => {
      parti = true
    }
  }, [actif, lieu, voile, x, y])
}
