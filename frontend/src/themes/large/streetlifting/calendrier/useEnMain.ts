import { type PointerEvent as PointerReact, useEffect, useRef } from 'react'

import { dateLongue } from '../../../../commun/format'
import type { NiveauAnimation } from '../../../types'
import styles from './Registre.module.css'

/** Avant ce nombre de pixels, c'est un clic, pas un geste. */
const JEU = { mouse: 6, touch: 10, pen: 8 } as const
/** Tenir une séance sur « mois suivant » le temps de le vouloir vraiment. */
const TOURNER = 550

interface Gestes {
  /** Ce jour l'accepte : une séance faite reste dans le passé, une séance à faire va de l'avant. */
  peut: (cle: string, iso: string) => boolean
  animation: NiveauAnimation
  /** La séance quitte la coque. */
  prise: (cle: string) => void
  /** Le jour au-dessus duquel elle pend, ou null si elle ne peut pas s'y poser. */
  viser: (iso: string | null) => void
  tourner: (delta: number) => void
  /** Elle est lâchée : sur un jour, ou null si elle revient à sa place. */
  lachee: (cle: string, iso: string | null) => void
}

interface Main {
  cle: string
  id: number
  el: HTMLElement
  filin: HTMLElement
  quel: HTMLElement
  l: number
  h: number
  depart: DOMRect
  /** La main, puis le crochet qui la suit. */
  x: number
  y: number
  px: number
  py: number
  vx: number
  vy: number
  angle: number
  va: number
  cible: string | null
  bouton: HTMLElement | null
  minuterie: number
  image: number
  avant: number
  finie: boolean
}

const jourSous = (x: number, y: number): string | null => {
  for (const el of document.elementsFromPoint?.(x, y) ?? []) {
    const iso = el.closest<HTMLElement>('[data-case]')?.dataset.case
    if (iso) return iso
  }
  return null
}

/**
 * Déplacer une séance à la main, à la souris, au doigt ou au stylet : elle se détache de la coque et pend au
 * bout d'une corde, avec son poids. Rien n'est écrit avant qu'on la lâche. Échap la remet à sa place.
 */
export function useEnMain(gestes: Gestes) {
  const g = useRef(gestes)
  useEffect(() => {
    g.current = gestes
  })
  const main = useRef<Main | null>(null)
  const nettoyer = useRef<(() => void) | null>(null)
  /** Le clic qui suit un lâcher n'ouvre pas la séance. */
  const vientDeGlisser = useRef(false)

  useEffect(
    () => () => {
      nettoyer.current?.()
      const m = main.current
      if (m) ranger(m)
      main.current = null
    },
    [],
  )

  function ranger(m: Main) {
    cancelAnimationFrame(m.image)
    window.clearTimeout(m.minuterie)
    m.bouton?.removeAttribute('data-appel')
    m.el.remove()
    m.filin.remove()
    delete document.documentElement.dataset.enMain
  }

  function peindre(m: Main) {
    m.el.style.transform = `translate3d(${(m.px - m.l / 2).toFixed(1)}px,${m.py.toFixed(1)}px,0) rotate(${m.angle.toFixed(2)}deg)`
    m.filin.style.transform = `translate3d(${(m.px - 4.5).toFixed(1)}px,${(m.py - window.innerHeight - 4).toFixed(1)}px,0)`
  }

  function balancer(m: Main, n: number) {
    if (m.finie) return
    let reste = Math.min(0.05, (n - m.avant) / 1000)
    m.avant = n
    while (reste > 0) {
      const dt = Math.min(0.006, reste)
      reste -= dt
      // Le crochet suit la main avec un peu de poids ; la séance balance dessous.
      const ax = (m.x - m.px) * 460 - m.vx * 38
      const ay = (m.y - m.h / 2 - m.py) * 460 - m.vy * 38
      m.vx += ax * dt
      m.vy += ay * dt
      m.px += m.vx * dt
      m.py += m.vy * dt
      m.va += (-m.angle * 150 - m.va * 8 - ax * 0.03) * dt
      m.angle = Math.max(-24, Math.min(24, m.angle + m.va * dt))
    }
    peindre(m)
    m.image = requestAnimationFrame((t) => balancer(m, t))
  }

  function suivre(m: Main, x: number, y: number) {
    m.x = x
    m.y = y
    if (g.current.animation !== 'cinema') {
      m.px = x
      m.py = y - m.h / 2
      peindre(m)
    }
    const bouton = document.elementFromPoint?.(x, y)?.closest<HTMLElement>('[data-tourne]') ?? null
    if (bouton !== m.bouton) {
      window.clearTimeout(m.minuterie)
      m.bouton?.removeAttribute('data-appel')
      m.bouton = bouton
      if (bouton) {
        bouton.dataset.appel = ''
        const tourner = () => {
          g.current.tourner(Number(bouton.dataset.tourne))
          m.minuterie = window.setTimeout(tourner, TOURNER * 1.6)
        }
        m.minuterie = window.setTimeout(tourner, TOURNER)
      }
    }
    const iso = jourSous(x, y)
    const cible = iso && g.current.peut(m.cle, iso) ? iso : null
    if (cible === m.cible) return
    m.cible = cible
    m.quel.textContent = cible ? dateLongue(cible).replace(/\s\S+$/u, '') : ''
    g.current.viser(cible)
  }

  function lacher(poser: boolean) {
    const m = main.current
    if (!m || m.finie) return
    m.finie = true
    nettoyer.current?.()
    const au = poser ? m.cible : null
    const place = au ? document.querySelector('[data-place]')?.getBoundingClientRect() : null
    const but = place ?? m.depart
    m.filin.remove()
    m.quel.remove()
    m.el.dataset.lachee = ''
    const finir = () => {
      if (main.current !== m) return
      ranger(m)
      main.current = null
      g.current.lachee(m.cle, au)
    }
    if (g.current.animation !== 'cinema' || typeof m.el.animate !== 'function') return finir()
    m.el.animate(
      [
        { transform: m.el.style.transform },
        { transform: `translate3d(${but.left}px,${but.top}px,0) rotate(0deg)` },
      ],
      {
        // Posée, elle tombe ; lâchée dans le vide, la corde la ramène.
        duration: au ? 210 : 340,
        easing: au ? 'cubic-bezier(0.5, 0, 0.9, 0.6)' : 'cubic-bezier(0.16, 1, 0.3, 1)',
        fill: 'forwards',
      },
    ).onfinish = finir
  }

  function detacher(source: HTMLElement, cle: string, e: PointerEvent) {
    const depart = source.getBoundingClientRect()
    const copie = source.cloneNode(true) as HTMLElement
    for (const attribut of ['id', 'title', 'aria-label', 'aria-expanded', 'aria-controls', 'data-montree'])
      copie.removeAttribute(attribut)
    copie.tabIndex = -1
    const creer = (classe: string | undefined) => {
      const el = document.createElement('div')
      el.className = classe ?? ''
      el.setAttribute('aria-hidden', 'true')
      return el
    }
    const el = creer(styles.enMain)
    const filin = creer(styles.filin)
    const quel = creer(styles.quel)
    el.style.width = `${depart.width}px`
    el.append(creer(styles.manille), quel, copie)
    document.body.append(filin, el)
    document.documentElement.dataset.enMain = ''
    const m: Main = {
      cle,
      id: e.pointerId,
      el,
      filin,
      quel,
      l: depart.width,
      h: depart.height,
      depart,
      x: e.clientX,
      y: e.clientY,
      px: depart.left + depart.width / 2,
      py: depart.top,
      vx: 0,
      vy: 0,
      angle: 0,
      va: 0,
      cible: null,
      bouton: null,
      minuterie: 0,
      image: 0,
      avant: performance.now(),
      finie: false,
    }
    main.current = m
    peindre(m)
    g.current.prise(cle)
    if (g.current.animation === 'cinema') m.image = requestAnimationFrame((t) => balancer(m, t))
    suivre(m, e.clientX, e.clientY)
  }

  return {
    /** Vrai une fois après un glisser : le clic qui le suit est à ignorer. */
    finDeGlisser: () => {
      const vrai = vientDeGlisser.current
      vientDeGlisser.current = false
      return vrai
    },
    tient: () => main.current !== null,
    abandonner: () => lacher(false),
    /** À l'appui sur une séance qui peut bouger. */
    prendre: (e: PointerReact<HTMLElement>, cle: string) => {
      vientDeGlisser.current = false
      if (e.button !== 0 || main.current) return
      const source = e.currentTarget
      const [x, y, id] = [e.clientX, e.clientY, e.pointerId]
      const jeu = JEU[e.pointerType as keyof typeof JEU] ?? JEU.mouse
      const bouger = (ev: PointerEvent) => {
        if (ev.pointerId !== id) return
        const m = main.current
        if (m) return suivre(m, ev.clientX, ev.clientY)
        if (Math.hypot(ev.clientX - x, ev.clientY - y) < jeu) return
        vientDeGlisser.current = true
        detacher(source, cle, ev)
      }
      const relacher = (ev: PointerEvent) => {
        if (ev.pointerId !== id) return
        if (main.current) lacher(ev.type === 'pointerup')
        nettoyer.current?.()
      }
      nettoyer.current?.()
      window.addEventListener('pointermove', bouger)
      window.addEventListener('pointerup', relacher)
      window.addEventListener('pointercancel', relacher)
      nettoyer.current = () => {
        window.removeEventListener('pointermove', bouger)
        window.removeEventListener('pointerup', relacher)
        window.removeEventListener('pointercancel', relacher)
        nettoyer.current = null
      }
    },
  }
}
