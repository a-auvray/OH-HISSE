import { type RefObject, useLayoutEffect, useRef } from 'react'

import type { NiveauAnimation } from '../../../types'

interface Place {
  y: number
  h: number
}

/** Où est chaque morceau dans la page, sans les mouvements en cours : ces mesures ignorent les transformations. */
function relever(racine: HTMLElement): Map<string, Place & { el: HTMLElement }> {
  const places = new Map<string, Place & { el: HTMLElement }>()
  for (const el of racine.querySelectorAll<HTMLElement>('[data-glisse-cle]'))
    places.set(el.dataset.glisseCle!, { el, y: el.offsetTop, h: el.offsetHeight })
  return places
}

export const DUREE = 460
export const ELAN = 'cubic-bezier(0.16, 1, 0.3, 1)'

/**
 * Quand une semaine s'ouvre ou se referme, chaque morceau glisse de l'ancienne place à la nouvelle au lieu
 * d'y sauter. Seules des transformations bougent : la mise en page n'est faite qu'une fois. Un mouvement
 * interrompu repart d'où il en est.
 */
export function useGlissement(
  ref: RefObject<HTMLElement | null>,
  /** Change avec la mise en page. */
  mise: unknown,
  /** Change avec le mois : on ne glisse pas d'un mois à l'autre. */
  mois: string,
  animation: NiveauAnimation,
): void {
  const avant = useRef<{ mois: string; places: Map<string, Place> } | null>(null)
  const courses = useRef(new Map<string, Animation>())
  useLayoutEffect(() => {
    const racine = ref.current
    if (!racine) return
    const apres = relever(racine)
    const passe = avant.current
    avant.current = { mois, places: apres }
    if (animation !== 'cinema' || !passe || passe.mois !== mois || typeof racine.animate !== 'function')
      return
    for (const [cle, { el, y, h }] of apres) {
      const a = passe.places.get(cle)
      if (!a || !h) continue
      const course = courses.current.get(cle)
      const encore =
        course?.playState === 'running' ? new DOMMatrixReadOnly(getComputedStyle(el).transform) : null
      const dy = a.y - y + (encore?.m42 ?? 0)
      const sy = el.dataset.glisse === 'etire' ? (a.h / h) * (encore?.m22 ?? 1) : 1
      if (Math.abs(dy) < 0.6 && Math.abs(sy - 1) < 0.01) continue
      course?.cancel()
      const nouvelle = el.animate(
        [{ transform: `translateY(${dy}px) scaleY(${sy})` }, { transform: 'none' }],
        { duration: DUREE, easing: ELAN },
      )
      courses.current.set(cle, nouvelle)
    }
  }, [ref, mise, mois, animation])
}
