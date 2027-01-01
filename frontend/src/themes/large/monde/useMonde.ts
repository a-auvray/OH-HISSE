import { useEffect, useSyncExternalStore } from 'react'

import { api } from '../../../api/client'
import { useTheme } from '../../contexte'
import { type Cadrage, type Lieu, monde } from './monde'

let demandee = 0

/** La météo du monde quand la page affichée ne l'a pas déjà lue : au plus une fois par demi-heure. */
function rafraichirMeteo(): void {
  if (Date.now() - demandee < 18e5) return
  demandee = Date.now()
  api
    .GET('/api/marine/conditions')
    .then((r) => monde.donnerMeteo(r.data ?? null))
    .catch(() => {
      // Pas de réseau : le monde garde un temps moyen, l'appli marche pareil.
      demandee = Date.now() - 15e5
    })
}

/** Pose le monde derrière la page et met le cap sur son lieu. */
export function useMonde(lieu: Lieu, cadrage?: Cadrage): void {
  const { animation, ciel } = useTheme()
  const { voile, coque, lune } = cadrage ?? {}
  const [cx, cy] = coque ?? []
  useEffect(() => {
    monde.installer(animation)
  }, [animation])
  useEffect(() => {
    monde.choisirCiel(ciel)
  }, [ciel])
  useEffect(() => {
    monde.aller(lieu, { voile, lune, coque: cx === undefined || cy === undefined ? undefined : [cx, cy] })
  }, [lieu, voile, cx, cy, lune])
  useEffect(rafraichirMeteo, [])
}

/** Le décalage choisi en heures (0 = maintenant) : la page se redessine quand on regarde une autre heure. */
export function useDecalage(): number {
  return useSyncExternalStore(monde.abonner, () => monde.decalageChoisi)
}
