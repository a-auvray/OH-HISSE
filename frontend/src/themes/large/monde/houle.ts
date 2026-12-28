/*
 * La houle de la tempête, la même pour le dessin (tempete.frag) et pour ce qui flotte : quatre trains de vagues
 * aux crêtes pincées. Le navire et la bouée montent et penchent avec l'eau qu'on voit sous eux.
 */

/** Longueur d'onde (mètres), cap (radians, 0 = vers l'horizon), hauteur, à-coup de départ. */
const TRAINS: readonly (readonly [number, number, number, number])[] = [
  [41, 2.72, 2.05, 0],
  [24, 3.42, 1.15, 1.7],
  [14.5, 2.35, 0.58, 4.1],
  [8.7, 3.05, 0.26, 2.6],
]
/** Une grosse houle paraît lente : la vraie vitesse des vagues, un peu retenue. */
const ALLURE = 0.86

export type Houle = Float32Array

/** Les quatre trains à un instant : vecteur d'onde (x, z), phase, hauteur. `force` : 1 en tempête, moins en sobre. */
export function houleA(temps: number, force = 1): Houle {
  const h = new Float32Array(16)
  TRAINS.forEach(([longueur, cap, hauteur, depart], i) => {
    const k = (2 * Math.PI) / longueur
    // En eau profonde, une vague longue va plus vite qu'une courte : ω² = g·k.
    const omega = Math.sqrt(9.81 * k) * ALLURE
    h.set(
      [k * Math.sin(cap), k * Math.cos(cap), (depart - omega * temps) % (2 * Math.PI), hauteur * force],
      i * 4,
    )
  })
  return h
}

/** La hauteur de l'eau en un point, autour du niveau moyen (relief() dans tempete.frag). */
export function hauteurDEau(h: Houle, x: number, z: number): number {
  let y = 0
  for (let i = 0; i < 16; i += 4)
    y += h[i + 3]! * (Math.exp(Math.sin(h[i]! * x + h[i + 1]! * z + h[i + 2]!) - 1) - 0.466)
  return y
}
