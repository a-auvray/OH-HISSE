import {
  type DragEvent,
  type PointerEvent as PointerReact,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from 'react'

import type { IdEspace } from '../../../espaces/espaces'
import { monde } from '../monde/monde'

/** Part de l'écran à tirer pour larguer les amarres. */
export const SEUIL = 0.15
/** Une main qui lance (en écrans par seconde) part même sans avoir tiré jusqu'au seuil. */
const LANCE = 1.1
/** Avant ce nombre de pixels, c'est un clic, pas un geste. */
const JEU = 8
/** Là où il n'y a rien, l'amarre ne cède presque pas. */
const COURT = 0.28
/** Deux appuis au même endroit en moins de temps : un double-clic, donc un mot à sélectionner. */
const DOUBLE = 420

export type Axe = 'x' | 'y'

/** Vers où mène un geste depuis l'accueil : on tire le paysage, donc la caméra part à l'opposé de la main. */
export function capDuGeste(axe: Axe, sens: number): IdEspace {
  if (axe === 'x') return sens > 0 ? 'streetlifting' : 'marine'
  return sens > 0 ? 'vie-courante' : 'objectifs'
}

/** Depuis un espace, un seul geste ramène à l'accueil : l'inverse de celui qui y a mené. */
export function rameneDe(espace: IdEspace, axe: Axe, sens: number): boolean {
  return capDuGeste(axe, -sens) === espace
}

/** L'amarre résiste : franche au début, de plus en plus dure. Rend la fraction de trajet parcourue. */
export function resister(tire: number): number {
  return Math.sign(tire) * 0.34 * (1 - Math.exp(-Math.abs(tire) / 0.24))
}

interface Prise {
  x: number
  y: number
  axe: Axe | null
  /** Au doigt : ce qu'il touche défile, le navigateur garde ce geste. */
  defile: boolean
  /** Dernières positions, pour la vitesse au lâcher. */
  traces: { t: number; x: number; y: number }[]
}

export interface Tirage<Cap extends string = IdEspace> {
  /** Où mène ce geste ; null : nulle part, l'amarre tient. */
  cap: Cap | null
  /** 0 : on commence à tirer ; 1 : lâcher suffit pour partir. */
  force: number
}

interface Options<Cap extends string> {
  /** Où mène un geste ; null s'il ne mène nulle part. */
  vers: (axe: Axe, sens: number) => Cap | null
  partir: (cap: Cap) => void
  /** L'endroit touché se laisse-t-il attraper ? Relu à chaque appui. */
  libre: (e: PointerReact) => boolean
  /** Une page de lecture : un double-clic, ou Maj, y sélectionne le texte au lieu de l'attraper. */
  lisible?: boolean
  /** La page qu'on tire au doigt : là où rien ne défile, le navigateur ne lui reprend pas la main. */
  page?: RefObject<HTMLElement | null>
}

/** Quelque chose défile-t-il de haut en bas sous ce doigt ? */
function peutDefiler(cible: Element, page: Element): boolean {
  for (let el: Element | null = cible; el && el !== page; el = el.parentElement)
    if (el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY))
      return true
  return false
}

const sansSelection = (e: Event) => e.preventDefault()

/**
 * Attraper le paysage et le tirer pour changer de lieu, depuis l'accueil comme depuis une page. Le geste
 * choisit un axe et s'y tient ; en deçà du seuil, le paysage revient en se balançant ; au-delà, on part avec
 * l'élan de la main. Un clic reste un clic.
 */
export function useTirage<Cap extends string>({
  vers,
  partir,
  libre,
  lisible = false,
  page: tenue,
}: Options<Cap>) {
  const prise = useRef<Prise | null>(null)
  const dernier = useRef({ t: -1e9, x: 0, y: 0 })
  const [tirage, setTirage] = useState<Tirage<Cap> | null>(null)

  const oublier = () => {
    prise.current = null
    document.removeEventListener('selectstart', sansSelection)
    setTirage(null)
  }
  const abandonner = () => {
    if (!prise.current) return
    oublier()
    monde.lacher()
  }
  useEffect(() => () => document.removeEventListener('selectstart', sansSelection), [])
  useEffect(() => {
    const el = tenue?.current
    if (!el) return
    const garder = (e: TouchEvent) => {
      if (prise.current && !prise.current.defile && e.touches.length === 1 && e.cancelable) e.preventDefault()
    }
    el.addEventListener('touchmove', garder, { passive: false })
    return () => el.removeEventListener('touchmove', garder)
  }, [tenue])

  return {
    tirage,
    gestes: {
      onPointerDown: (e: PointerReact) => {
        const avant = dernier.current
        dernier.current = { t: e.timeStamp, x: e.clientX, y: e.clientY }
        const double =
          e.timeStamp - avant.t < DOUBLE && Math.hypot(e.clientX - avant.x, e.clientY - avant.y) < JEU
        // Au doigt, sur un écran étroit, la page défile : le geste lui appartient.
        if (e.button !== 0 || (e.pointerType === 'touch' && window.innerWidth < 900)) return
        // Un deuxième doigt ne reprend pas la page que le premier tient déjà.
        if (prise.current?.axe || (lisible && (double || e.shiftKey)) || !libre(e)) return
        const defile = e.pointerType === 'touch' && peutDefiler(e.target as Element, e.currentTarget)
        prise.current = { x: e.clientX, y: e.clientY, axe: null, defile, traces: [] }
        document.addEventListener('selectstart', sansSelection)
      },
      onPointerMove: (e: PointerReact) => {
        const p = prise.current
        if (!p) return
        // Le bouton a été relâché hors de la fenêtre : la main ne tient plus rien.
        if (e.pointerType === 'mouse' && !(e.buttons & 1)) return abandonner()
        const dx = e.clientX - p.x
        const dy = e.clientY - p.y
        const page = e.currentTarget as HTMLElement
        if (!p.axe) {
          if (Math.hypot(dx, dy) < JEU) return
          // Un autre geste a pris la main entre-temps (une séance qu'on glisse) : elle est à lui. Au doigt, ce
          // signe ne dit rien : le navigateur tient d'office l'endroit touché.
          const cible = e.target as Element
          const autre = e.pointerType !== 'touch' && cible !== page && cible.hasPointerCapture?.(e.pointerId)
          if (autre) return oublier()
          dernier.current.t = -1e9
          p.axe = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
          page.setPointerCapture(e.pointerId)
        }
        p.traces = [...p.traces.slice(-5), { t: e.timeStamp, x: e.clientX, y: e.clientY }]
        const tire = p.axe === 'x' ? dx / window.innerWidth : dy / window.innerHeight
        const cap = vers(p.axe, tire)
        const r = resister(tire) * (cap ? 1 : COURT)
        monde.tirer(p.axe === 'x' ? -r : 0, p.axe === 'x' ? 0 : r)
        const force = Math.min(1, Math.abs(tire) / SEUIL)
        setTirage({ cap, force: Math.round(force * 20) / 20 })
      },
      onPointerUp: (e: PointerReact) => {
        const p = prise.current
        if (!p?.axe) return oublier()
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
        const cap = vers(axe, tire)
        if (!cap || (Math.abs(tire) < SEUIL && !lance)) return abandonner()
        oublier()
        partir(cap)
      },
      onPointerCancel: abandonner,
      onDragStart: (e: DragEvent) => {
        if (prise.current) e.preventDefault()
      },
    },
  }
}
