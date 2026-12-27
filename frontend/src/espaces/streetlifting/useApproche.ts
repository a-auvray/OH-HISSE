import { type FocusEvent, type PointerEvent, useEffect, useRef, useState } from 'react'

/** Le temps de vouloir : passer sur une séance pour aller à la suivante n'ouvre rien. */
const INTENTION = 130

/** Vrai quand la souris s'attarde sur une séance ou que le clavier y est : c'est là que ses gestes paraissent. */
export function useApproche() {
  const [proche, setProche] = useState(false)
  const attente = useRef(0)
  useEffect(() => () => window.clearTimeout(attente.current), [])
  return {
    proche,
    autour: {
      onPointerEnter: (e: PointerEvent) => {
        if (e.pointerType !== 'touch') attente.current = window.setTimeout(() => setProche(true), INTENTION)
      },
      onPointerLeave: (e: PointerEvent<HTMLElement>) => {
        window.clearTimeout(attente.current)
        if (!e.currentTarget.querySelector(':focus-visible')) setProche(false)
      },
      onFocus: (e: FocusEvent) => {
        if (e.target.matches(':focus-visible')) setProche(true)
      },
      onBlur: (e: FocusEvent) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setProche(false)
      },
    },
  }
}
