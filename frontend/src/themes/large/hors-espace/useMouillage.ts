import { type RefObject, useLayoutEffect } from 'react'
import { useLocation } from 'react-router'

import type { IdEspace } from '../../../espaces/espaces'
import { useTheme } from '../../contexte'
import { monde } from '../monde/monde'

/** Au pire, l'image de la page s'efface quand même (onglet en arrière-plan). */
const DELAI_MAX = 1600

/**
 * Compte, succès, classements et rappels ne sont dans aucun espace, donc dans aucune scène : la page se déclare
 * elle-même au monde, là où elle mouille, et suit la caméra comme les autres. Rien ne la retient quand on s'en
 * va : une image d'elle finit le voyage à sa place.
 */
export function useMouillage(cadre: RefObject<HTMLElement | null>, lieu: IdEspace | undefined): void {
  const { animation } = useTheme()
  const { pathname } = useLocation()
  useLayoutEffect(() => {
    const el = cadre.current
    if (!el || !lieu) return
    const retirer = monde.monter(el, lieu)
    return () => {
      const parti = window.location.pathname === '/' && pathname !== '/'
      if (parti && animation === 'cinema') laisserPartir(el, lieu)
      retirer()
    }
  }, [cadre, lieu, pathname, animation])
}

function laisserPartir(el: HTMLElement, lieu: IdEspace): void {
  const image = el.cloneNode(true) as HTMLElement
  image.inert = true
  image.setAttribute('aria-hidden', 'true')
  document.body.append(image)
  // Le clone repart du haut : il reprend le défilement de la page.
  const defilants = el.querySelectorAll('*')
  image.querySelectorAll('*').forEach((c, i) => {
    if (defilants[i]?.scrollTop) c.scrollTop = defilants[i].scrollTop
  })
  const retirer = monde.monter(image, lieu)
  const finir = () => {
    clearTimeout(secours)
    retirer()
    image.remove()
  }
  const secours = setTimeout(finir, DELAI_MAX)
  monde.quandSortie(image, finir)
}
