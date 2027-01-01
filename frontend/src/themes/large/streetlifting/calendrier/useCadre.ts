import { type RefObject, useLayoutEffect, useState } from 'react'

import { surPolice } from '../../polices'
import { mesuresPour, oublierLesMesures, rangerLaJauge } from './mesurer'

export interface Cadre {
  l: number
  h: number
  /** L'unité du thème (--u), en pixels. */
  u: number
  /** Change quand les textes sont à mesurer de nouveau. */
  version: number
}

/** La place offerte au mois, au pixel près : la fenêtre, les polices, tout ce qui change une largeur de texte. */
export function useCadre(ref: RefObject<HTMLElement | null>): Cadre {
  const [cadre, setCadre] = useState<Cadre>({ l: 0, h: 0, u: 1, version: 0 })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const mesurer = (polices = false) => {
      const u = Math.min(window.innerWidth / 1920, window.innerHeight / 940)
      setCadre((c) => {
        const [l, h] = [el.clientWidth, el.clientHeight]
        if (!polices && c.l === l && c.h === h && c.u === u) return c
        if (polices) oublierLesMesures()
        mesuresPour(u)
        return { l, h, u, version: c.version + 1 }
      })
    }
    const observateur = new ResizeObserver(() => mesurer())
    observateur.observe(el)
    mesurer()
    const oublier = surPolice(() => mesurer(true))
    return () => {
      oublier()
      observateur.disconnect()
      rangerLaJauge()
    }
  }, [ref])
  return cadre
}
