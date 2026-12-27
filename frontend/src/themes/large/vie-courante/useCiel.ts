import { useEffect, useState } from 'react'

import { monde } from '../monde/monde'
import { luminance, type Place, placeDeLAstre, REPOS, voileDuCiel } from './ciel'

/** Le ciel change lentement ; il défile vite quand on regarde une autre heure. */
const TOUTES_LES = 1000

/**
 * Suit le ciel tant que la page est là : la place de l'astre, et le voile qu'il faut au monde pour qu'on
 * lise dessus. Le voile est mis ici et non dans cadrages.ts parce qu'il dépend de l'heure et du temps.
 */
export function useCiel(): Place {
  const [place, setPlace] = useState<Place>(REPOS)
  useEffect(() => {
    let voile = -1
    const lire = () => {
      // La page s'en va (elle sort encore du champ) : le monde appartient déjà à la suivante.
      if (window.location.pathname.replace(/\/+$/, '') !== '/vie-courante') return
      const ciel = document.documentElement.style
      const voulu = voileDuCiel(
        luminance(ciel.getPropertyValue('--ciel-milieu')),
        luminance(ciel.getPropertyValue('--ciel-horizon')),
      )
      if (Math.abs(voulu - voile) > 0.02) {
        voile = voulu
        monde.aller('vie-courante', { voile })
      }
      const p = placeDeLAstre(monde.instant, monde.conditions?.soleil)
      setPlace((avant) =>
        avant.astre === p.astre && Math.abs(avant.x - p.x) + Math.abs(avant.y - p.y) < 0.002 ? avant : p,
      )
    }
    // Après la coque, qui met le cap sur la page dans le même temps.
    const image = requestAnimationFrame(lire)
    const minuterie = window.setInterval(lire, TOUTES_LES)
    return () => {
      cancelAnimationFrame(image)
      clearInterval(minuterie)
    }
  }, [])
  return place
}
