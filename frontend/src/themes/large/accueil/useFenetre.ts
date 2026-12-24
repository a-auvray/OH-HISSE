import { useSyncExternalStore } from 'react'

/** En dessous, l'accueil s'empile en une colonne qui défile (les mêmes bornes que dans Accueil.module.css). */
const ETROIT = '(max-width: 899px), (max-height: 519px)'

let vue = ''
const lire = () => {
  const etroit = window.matchMedia?.(ETROIT).matches ?? false
  const suivante = `${window.innerWidth} ${window.innerHeight} ${etroit}`
  if (suivante !== vue) vue = suivante
  return vue
}
const abonner = (suite: () => void) => {
  window.addEventListener('resize', suite)
  return () => window.removeEventListener('resize', suite)
}

export interface Fenetre {
  largeur: number
  hauteur: number
  /** L'unité du thème (--u) : 1 pixel d'un écran de 1920 × 940. */
  u: number
  etroit: boolean
}

/** La taille de la fenêtre, pour ce qui se calcule : le corps des lettres et la corde. */
export function useFenetre(): Fenetre {
  const [largeur = 1920, hauteur = 940, etroit] = useSyncExternalStore(abonner, lire).split(' ')
  return {
    largeur: Number(largeur),
    hauteur: Number(hauteur),
    u: Math.min(Number(largeur) / 1920, Number(hauteur) / 940),
    etroit: etroit === 'true',
  }
}
