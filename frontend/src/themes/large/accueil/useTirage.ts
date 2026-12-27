import { type DragEvent, type PointerEvent as PointerReact, useRef, useState } from 'react'
import { useNavigate } from 'react-router'

import type { IdEspace } from '../../../espaces/espaces'
import { monde } from '../monde/monde'

/** Part de l'écran à tirer pour larguer les amarres. */
export const SEUIL = 0.15
/** Une main qui lance (en écrans par seconde) part même sans avoir tiré jusqu'au seuil. */
const LANCE = 1.1
/** Avant ce nombre de pixels, c'est un clic, pas un geste. */
const JEU = 8

type Axe = 'x' | 'y'

/** Vers où mène un geste : on tire le paysage, donc la caméra part à l'opposé de la main. */
export function capDuGeste(axe: Axe, sens: number): IdEspace {
  if (axe === 'x') return sens > 0 ? 'streetlifting' : 'marine'
  return sens > 0 ? 'vie-courante' : 'objectifs'
}

/** L'amarre résiste : franche au début, de plus en plus dure. Rend la fraction de trajet parcourue. */
export function resister(tire: number): number {
  return Math.sign(tire) * 0.34 * (1 - Math.exp(-Math.abs(tire) / 0.24))
}

interface Prise {
  x: number
  y: number
  axe: Axe | null
  /** Dernières positions, pour la vitesse au lâcher. */
  traces: { t: number; x: number; y: number }[]
}

export interface Tirage {
  cap: IdEspace
  /** 0 : on commence à tirer ; 1 : lâcher suffit pour partir. */
  force: number
}

/**
 * Attraper le paysage et le tirer pour changer de lieu. Le geste choisit un axe et s'y tient ; en deçà du
 * seuil, le paysage revient en se balançant ; au-delà, on part avec l'élan de la main. Un simple clic sur un
 * lien reste un clic.
 */
export function useTirage(apres: () => void) {
  const naviguer = useNavigate()
  const prise = useRef<Prise | null>(null)
  const [tirage, setTirage] = useState<Tirage | null>(null)

  const abandonner = () => {
    prise.current = null
    setTirage(null)
    monde.lacher()
  }

  return {
    tirage,
    gestes: {
      onPointerDown: (e: PointerReact) => {
        // Au doigt, sur un écran étroit, la page défile : le geste lui appartient.
        if (e.button !== 0 || (e.pointerType === 'touch' && window.innerWidth < 900)) return
        if ((e.target as HTMLElement).closest('button, input')) return
        prise.current = { x: e.clientX, y: e.clientY, axe: null, traces: [] }
      },
      onPointerMove: (e: PointerReact) => {
        const p = prise.current
        if (!p) return
        const dx = e.clientX - p.x
        const dy = e.clientY - p.y
        if (!p.axe) {
          if (Math.hypot(dx, dy) < JEU) return
          p.axe = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
          ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
        }
        p.traces = [...p.traces.slice(-5), { t: e.timeStamp, x: e.clientX, y: e.clientY }]
        const tire = p.axe === 'x' ? dx / window.innerWidth : dy / window.innerHeight
        const r = resister(tire)
        monde.tirer(p.axe === 'x' ? -r : 0, p.axe === 'x' ? 0 : r)
        const force = Math.min(1, Math.abs(tire) / SEUIL)
        setTirage({ cap: capDuGeste(p.axe, tire), force: Math.round(force * 20) / 20 })
      },
      onPointerUp: (e: PointerReact) => {
        const p = prise.current
        if (!p?.axe) {
          prise.current = null
          return
        }
        const axe = p.axe
        const tire =
          axe === 'x' ? (e.clientX - p.x) / window.innerWidth : (e.clientY - p.y) / window.innerHeight
        const debut = p.traces[0]
        const duree = debut ? (e.timeStamp - debut.t) / 1000 : 0
        const vitesse =
          debut && duree > 0.01
            ? (axe === 'x'
                ? (e.clientX - debut.x) / window.innerWidth
                : (e.clientY - debut.y) / window.innerHeight) / duree
            : 0
        const lance = Math.abs(tire) > 0.04 && Math.abs(vitesse) > LANCE && vitesse * tire > 0
        if (Math.abs(tire) < SEUIL && !lance) return abandonner()
        prise.current = null
        setTirage(null)
        apres()
        void naviguer(`/${capDuGeste(axe, tire)}`)
      },
      onPointerCancel: abandonner,
      onDragStart: (e: DragEvent) => e.preventDefault(),
    },
  }
}
