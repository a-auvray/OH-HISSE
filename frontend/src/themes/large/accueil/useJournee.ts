import { useEffect, useRef, useState, type WheelEvent } from 'react'

import { monde } from '../monde/monde'
import { noterGeste } from './indices'

const HEURE = 36e5
const QUART = HEURE / 4
/** Sans rien toucher pendant ce temps, la journée se rembobine jusqu'à maintenant. */
const RETOUR = 6000

/** L'heure ronde la plus proche : on regarde 13 h 00, pas 13 h 07. Tout près de maintenant, c'est maintenant. */
export function auQuart(heures: number, maintenant: number): number {
  if (heures < 0.12) return 0
  const t = Math.round((maintenant + heures * HEURE) / QUART) * QUART
  return Math.max(0, (t - maintenant) / HEURE)
}

export const revenir = () => monde.regarderHeure(0, true)

/** La molette fait défiler la journée ; sans y toucher, on revient à maintenant. */
export function useMolette(decalage: number, actif: boolean) {
  /** Le défilement réel : les quarts d'heure affichés n'en perdent pas les petits gestes du pavé tactile. */
  const brut = useRef<{ voulu: number; montre: number } | null>(null)

  useEffect(() => {
    if (decalage === 0) return
    let minuterie = setTimeout(revenir, RETOUR)
    const repousser = () => {
      clearTimeout(minuterie)
      minuterie = setTimeout(revenir, RETOUR)
    }
    const gestes = ['pointermove', 'pointerdown', 'wheel', 'keydown'] as const
    for (const g of gestes) window.addEventListener(g, repousser, { passive: true })
    return () => {
      clearTimeout(minuterie)
      for (const g of gestes) window.removeEventListener(g, repousser)
    }
  }, [decalage])

  return (e: WheelEvent) => {
    if (!actif || e.ctrlKey) return
    const pixels = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY
    const choisi = monde.decalageChoisi
    const depart = brut.current?.montre === choisi ? brut.current.voulu : choisi
    const voulu = Math.min(monde.horizon, Math.max(0, depart + pixels / 200))
    monde.regarderHeure(auQuart(voulu, Date.now()))
    brut.current = { voulu, montre: monde.decalageChoisi }
    if (monde.decalageChoisi > 0) noterGeste('molette')
  }
}

/** Maintenant, relu toutes les vingt secondes. */
export function useMaintenant(): Date {
  const [t, setT] = useState(() => new Date())
  useEffect(() => {
    const m = setInterval(() => setT(new Date()), 2e4)
    return () => clearInterval(m)
  }, [])
  return t
}
