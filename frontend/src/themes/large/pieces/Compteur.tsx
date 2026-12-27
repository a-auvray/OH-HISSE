import { useEffect, useRef } from 'react'

import { useTheme } from '../../contexte'
import { sorti } from '../monde/lumiere'

/**
 * Un nombre qui va d'une valeur à l'autre au lieu de sauter. Il part de la valeur affichée, même au
 * milieu d'un trajet. Les lecteurs d'écran ne lisent que la valeur d'arrivée.
 */
export function Compteur({
  valeur,
  ecrire,
  duree = 700,
  className,
}: {
  valeur: number
  ecrire: (v: number) => string
  duree?: number
  className?: string
}) {
  const { animation } = useTheme()
  const el = useRef<HTMLSpanElement>(null)
  const vue = useRef(valeur)
  const format = useRef(ecrire)
  useEffect(() => {
    format.current = ecrire
  })
  useEffect(() => {
    const depart = vue.current
    const poser = (v: number) => {
      vue.current = v
      if (el.current) el.current.textContent = format.current(v)
    }
    if (animation === 'immobile' || depart === valeur) {
      poser(valeur)
      return
    }
    let image = 0
    const debut = performance.now()
    const pas = (n: number) => {
      const t = Math.min(1, (n - debut) / duree)
      poser(t >= 1 ? valeur : depart + (valeur - depart) * sorti(t))
      if (t < 1) image = requestAnimationFrame(pas)
    }
    image = requestAnimationFrame(pas)
    return () => cancelAnimationFrame(image)
  }, [valeur, duree, animation])
  return (
    <span className={className}>
      <span ref={el} aria-hidden="true">
        {ecrire(valeur)}
      </span>
      <span className="sr-only">{ecrire(valeur)}</span>
    </span>
  )
}
