import type { DragEvent } from 'react'

import styles from './Calendrier.module.css'

/** Une image vide : le navigateur n'affiche pas sa copie figée, la nôtre suit la main. */
let vide: HTMLImageElement | null = null
function imageVide(): HTMLImageElement {
  vide ??= Object.assign(new Image(), {
    src: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
  })
  return vide
}

/** À lire d'avance : au premier glisser, une image pas encore chargée laisserait passer la copie figée. */
export const preparerLaMain = () => void (typeof Image !== 'undefined' && imageVide())

/**
 * Dans le thème Le large, la séance qu'on déplace est un vrai pavillon tenu à la main : il suit avec un
 * léger retard, se couche dans le vent de la course, et revient à sa place si on le lâche dans le vide.
 * Dans les autres thèmes, ou animations réduites, le glisser reste celui du navigateur.
 */
export function prendreEnMain(e: DragEvent<HTMLElement>): void {
  const { theme, animations } = document.documentElement.dataset
  if (theme !== 'large' || animations === 'immobile' || animations === 'sobre') return
  const source = e.currentTarget
  const racine = source.closest<HTMLElement>(`.${styles.calendrier}`)
  if (!racine || !e.dataTransfer.setDragImage) return

  const depart = source.getBoundingClientRect()
  const prise = { x: e.clientX - depart.left, y: e.clientY - depart.top }
  const copie = source.cloneNode(true) as HTMLElement
  copie.removeAttribute('title')
  copie.setAttribute('aria-hidden', 'true')
  copie.tabIndex = -1
  copie.classList.add(styles.enMain!)
  copie.style.width = `${depart.width}px`
  copie.style.height = `${depart.height}px`
  copie.style.transformOrigin = `${prise.x}px ${prise.y}px`
  e.dataTransfer.setDragImage(imageVide(), 0, 0)

  const but = { x: depart.left, y: depart.top }
  const lieu = { x: depart.left, y: depart.top, vx: 0, vy: 0, angle: 0, va: 0, taille: 1 }
  let fin: 'tenue' | 'posee' | 'lachee' = 'tenue'
  let avant = performance.now()
  let debutFin = 0

  const peindre = () => {
    copie.style.transform = `translate3d(${lieu.x.toFixed(1)}px,${lieu.y.toFixed(1)}px,0) rotate(${lieu.angle.toFixed(2)}deg) skewY(${(-lieu.angle * 0.35).toFixed(2)}deg) scale(${lieu.taille.toFixed(3)})`
  }
  const viser = (ev: globalThis.DragEvent) => {
    but.x = ev.clientX - prise.x
    but.y = ev.clientY - prise.y
  }
  const finir = (issue: 'posee' | 'lachee') => () => {
    if (fin !== 'tenue') return
    fin = issue
    debutFin = performance.now()
    if (issue === 'lachee') Object.assign(but, { x: depart.left, y: depart.top })
    document.removeEventListener('dragover', viser, true)
    document.removeEventListener('drop', poser, true)
    document.removeEventListener('dragend', lacher, true)
  }
  const poser = finir('posee')
  const lacher = finir('lachee')

  const avancer = (n: number) => {
    if (!copie.isConnected) return
    let reste = Math.min(0.05, (n - avant) / 1000)
    avant = n
    while (reste > 0) {
      const dt = Math.min(0.006, reste)
      reste -= dt
      const [raideur, frein] = fin === 'lachee' ? [260, 26] : [620, 38]
      lieu.vx += ((but.x - lieu.x) * raideur - lieu.vx * frein) * dt
      lieu.vy += ((but.y - lieu.y) * raideur - lieu.vy * frein) * dt
      lieu.x += lieu.vx * dt
      lieu.y += lieu.vy * dt
      // Le vent de la course couche le pavillon, puis il se balance en s'arrêtant.
      const couche = fin === 'tenue' ? Math.max(-16, Math.min(16, lieu.vx * 0.011)) : 0
      lieu.va += ((couche - lieu.angle) * 190 - lieu.va * 11) * dt
      lieu.angle += lieu.va * dt
      lieu.taille += ((fin === 'tenue' ? 1.08 : 1) - lieu.taille) * Math.min(1, dt * 16)
    }
    peindre()
    const passe = debutFin ? n - debutFin : 0
    if (fin === 'posee') copie.style.opacity = String(Math.max(0, 1 - passe / 220))
    const arrivee =
      fin === 'lachee' && Math.hypot(but.x - lieu.x, but.y - lieu.y) < 0.7 && Math.abs(lieu.vx) < 12
    if ((fin === 'posee' && passe > 220) || arrivee || passe > 1200) copie.remove()
    else requestAnimationFrame(avancer)
  }

  document.addEventListener('dragover', viser, true)
  document.addEventListener('drop', poser, true)
  document.addEventListener('dragend', lacher, true)
  peindre()
  racine.append(copie)
  requestAnimationFrame(avancer)
}
