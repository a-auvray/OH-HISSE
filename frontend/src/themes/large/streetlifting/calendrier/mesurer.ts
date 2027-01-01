import type { Largeur } from './mise'
import styles from './Registre.module.css'

/** Le corps de texte et sa largeur suivent la fenêtre : la mémoire se vide quand elle change. */
let memoire = new Map<string, number>()
let jauge: HTMLSpanElement | null = null

/** La largeur d'un texte tel que la feuille de style l'écrira. Mesuré une fois, puis retenu. */
export const mesurer: Largeur = (texte, corps) => {
  const cle = `${corps}|${texte}`
  const connue = memoire.get(cle)
  if (connue !== undefined) return connue
  if (!jauge?.isConnected) {
    jauge = document.createElement('span')
    jauge.className = styles.jauge!
    jauge.setAttribute('aria-hidden', 'true')
    document.body.append(jauge)
  }
  jauge.dataset.corps = corps
  jauge.textContent = texte
  const largeur = jauge.offsetWidth
  memoire.set(cle, largeur)
  return largeur
}

/** La fenêtre a changé d'unité : les textes n'ont plus la même largeur. Revenir au calendrier ne remesure rien. */
let unite = 0
export function mesuresPour(u: number): void {
  if (u !== unite) oublierLesMesures()
  unite = u
}

export function oublierLesMesures(): void {
  memoire = new Map()
}

export function rangerLaJauge(): void {
  jauge?.remove()
  jauge = null
}
