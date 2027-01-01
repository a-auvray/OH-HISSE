import { lisse } from './lumiere'

/*
 * La mer de la tempête : des lames rangées en plans, de la plus proche à la plus lointaine. Chacune a son profil, que
 * le dessin (tempete.frag) et ce qui flotte partagent : le navire et la bouée montent et penchent avec la lame qui les
 * porte, et le pied du titre trempe dans celle qui passe devant lui.
 */

/** Distance à l'œil, niveau moyen, hauteur, longueur de la lame, en mètres ; à-coup de départ. */
export const LAMES: readonly (readonly [number, number, number, number, number])[] = [
  [6.5, 0.72, 0.42, 13, 0.4],
  [11, 0.7, 0.66, 19, 2.9],
  [20, 0.55, 1.05, 27, 5.1],
  [37, 0.1, 1.6, 37, 1.3],
  [62, 0, 3.0, 56, 3.7],
  [105, 0, 4.6, 78, 0.2],
  [180, 0, 6.2, 104, 4.4],
  [330, 0, 8.0, 150, 2.2],
  [640, 0, 9.0, 190, 5.6],
]
/** Celle qui porte le navire, celle qui porte la bouée. */
export const NAVIRE = 5
export const BOUEE = 3
/** Le titre se tient devant cette lame-là, et derrière les plus proches. */
export const TITRE = 4

/** Les trois trains d'une lame : longueur (part de la lame), hauteur, allure ; le dernier va à contre-vent. */
const TRAINS = [
  [1, 1, 1],
  [0.381, 0.34, 1],
  [0.57, 0.3, -0.8],
] as const
/** La vraie vitesse des vagues, retenue : une grosse mer paraît lente, et une lame proche ne file pas sous les textes. */
const allure = (lame: number) => 0.68 - 0.36 * lisse(4, 0, lame)

/** Pour chaque lame : ses trois phases, et sa hauteur du moment. */
export type Houle = Float32Array

export function houleA(temps: number, force = 1): Houle {
  const h = new Float32Array(LAMES.length * 4)
  LAMES.forEach(([, , hauteur, longueur, depart], i) => {
    TRAINS.forEach(([part, , sens], j) => {
      const omega = Math.sqrt((9.81 * 2 * Math.PI) / (longueur * part)) * allure(i) * sens
      h[i * 4 + j] = (omega * temps + depart * (1 + j * 1.7)) % (2 * Math.PI)
    })
    h[i * 4 + 3] = hauteur * force
  })
  return h
}

/** Une crête pincée, un creux rond, le devant plus raide que le dos (cime() dans tempete.frag). */
function cime(p: number): number {
  const s = Math.sin((p - 0.5 * (1 - Math.cos(p))) * 0.5)
  return 1.25 - 2 * Math.sqrt(s * s + 0.012)
}

/** La hauteur d'une lame à l'abscisse `s`, en mètres (profil() dans tempete.frag). */
export function hauteurDEau(h: Houle, lame: number, s: number): number {
  const [, niveau, , longueur] = LAMES[lame]!
  const k = (2 * Math.PI) / longueur
  let y = 0
  TRAINS.forEach(([part, haut], j) => (y += haut * cime((k / part) * s + h[lame * 4 + j]!)))
  return niveau + y * h[lame * 4 + 3]!
}

/** D'où l'on regarde : la caméra (lacet, assiette, roulis) et la place du monde. */
interface Vue {
  camera: readonly [number, number, number]
  position: readonly [number, number]
}
const FOCALE = 0.83

/** Où une lame coupe la verticale `x` de l'écran (en hauteurs, depuis le milieu), roulis non compté. `oeil` en mètres. */
export function eauALEcran(
  h: Houle,
  lame: number,
  x: number,
  { camera, position }: Vue,
  oeil: number,
): number {
  const [r, niveau] = LAMES[lame]!
  const s = (camera[0] + Math.atan(x * FOCALE)) * r + position[0] * 3
  let y = hauteurDEau(h, lame, s)
  // Près de nous, les crêtes se penchent.
  const penche = (0.42 / h[lame * 4 + 3]!) * lisse(6, 1, lame)
  if (penche && y > niveau) y = hauteurDEau(h, lame, s + penche * (y - niveau) ** 2)
  return -Math.tan(camera[1]) / FOCALE + (y - oeil) / r / FOCALE
}

/** Un navire sur sa lame : son milieu et sa demi-longueur, en mètres le long d'elle. Rend sa hauteur et sa pente. */
export function porter(h: Houle, lame: number, s: number, demi: number): [number, number] {
  const [a, b, c] = [-1, 0, 1].map((e) => hauteurDEau(h, lame, s + e * demi)) as [number, number, number]
  return [(a + 2 * b + c) / 4, Math.atan2(c - a, demi * 2)]
}

/**
 * La gerbe à l'étrave : combien elle monte (0 à 1), et sa graine. L'étrave tape quand la mer monte vers elle plus vite
 * qu'elle ne se relève ; l'eau jaillit, puis retombe en une seconde et demie.
 */
export function gerbeA(temps: number, force: number, s: number, demi: number): [number, number] {
  const enfonce = (t: number) => {
    const h = houleA(t, force)
    const [y, pente] = porter(h, NAVIRE, s, demi)
    return hauteurDEau(h, NAVIRE, s + demi) - y - Math.tan(pente * 0.9) * demi
  }
  let forte = 0
  let graine = 0
  const PAS = 0.25
  const premier = Math.floor(temps / PAS)
  for (let i = 0; i < 7; i++) {
    const debut = (premier - i) * PAS
    const u = (temps - debut) / 1.6
    if (u < 0 || u > 1) continue
    const choc = lisse(0.35, 1.5, (enfonce(debut) - enfonce(debut - 0.2)) / 0.2)
    const y = choc * Math.sin(Math.PI * Math.sqrt(u))
    if (y > forte) {
      forte = y
      graine = (Math.floor(debut / 1.6) * 0.37) % 1
    }
  }
  return [forte, graine]
}
