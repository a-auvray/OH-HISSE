import { usePresence } from 'motion/react'
import { useEffect, useLayoutEffect, useRef } from 'react'

import { useTheme } from '../contexte'
import type { PropsScene } from '../types'
import { monde } from './monde/monde'
import styles from './Scene.module.css'

/** Au pire, une page sortie du champ disparaît quand même (onglet en arrière-plan, par exemple). */
const DELAI_MAX = 1600

/**
 * La transition du Large n'en est pas une : c'est un voyage. La caméra va d'un lieu à l'autre dans le
 * monde, et les pages, posées à leur place, entrent et sortent du champ avec elle. On peut faire
 * demi-tour en route. En sobre, un fondu ; en immobile, rien.
 */
export function SceneLarge({ espace, children }: PropsScene) {
  const { animation } = useTheme()
  const cadre = useRef<HTMLDivElement>(null)
  const [presente, disparaitre] = usePresence()
  const lieu = espace ?? 'accueil'

  useLayoutEffect(() => {
    monde.installer(animation)
    return cadre.current ? monde.monter(cadre.current, lieu) : undefined
    // Le niveau d'animation est suivi par la page elle-même.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lieu])

  useEffect(() => {
    const el = cadre.current
    if (!el) return
    if (presente) {
      monde.rester(el)
      return
    }
    if (animation !== 'cinema') {
      disparaitre()
      return
    }
    monde.quandSortie(el, disparaitre)
    const secours = setTimeout(disparaitre, DELAI_MAX)
    return () => clearTimeout(secours)
  }, [presente, disparaitre, animation])

  return (
    <div
      ref={cadre}
      className={styles.scene}
      data-lieu={lieu}
      data-sort={!presente || undefined}
      inert={!presente}
    >
      {children}
    </div>
  )
}
