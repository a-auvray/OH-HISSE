/** Un ressort amorti : où il est, et sa vitesse. */
export interface Ressort {
  x: number
  v: number
}

/** Un pas de ressort : `f` sa vivacité, `z` son amortissement. */
export function avancer(r: Ressort, but: number, f: number, z: number, dt: number) {
  r.v += ((but - r.x) * f * f - 2 * z * f * r.v) * dt
  r.x += r.v * dt
}

/** Une plaque de la chaîne : sa hauteur sous le poids, et son inclinaison dans le ciel, en degrés. */
export interface Maille {
  y: Ressort
  angle: Ressort
}

export const maille = (y: number): Maille => ({ y: { x: y, v: 0 }, angle: { x: 0, v: 0 } })

/**
 * Un pas pour toute la chaîne. Une plaque monte jusqu'à sa place et bute sous celle d'avant ; chacune suit
 * l'inclinaison de celle qui la porte, avec un temps de retard. Rend le choc à transmettre au poids.
 */
export function balancer(mailles: readonly Maille[], places: readonly number[], porteur: number, dt: number) {
  let choc = 0
  let dessus = porteur
  mailles.forEach((m, i) => {
    const place = places[i] ?? 0
    const venaitDuBas = m.y.x > place
    avancer(m.y, place, 10.5, 0.62, dt)
    if (venaitDuBas && m.y.x <= place) {
      choc += Math.max(0, -m.y.v)
      m.y.x = place
      m.y.v *= -0.2
    }
    avancer(m.angle, dessus, 6.4, 0.2, dt)
    dessus = m.angle.x
  })
  return choc
}

/** De combien chaque plaque part de côté, dans le repère du poids : la somme des penchants au-dessus d'elle. */
export function deriver(mailles: readonly Maille[], porteur: number, pas: number): number[] {
  let x = 0
  return mailles.map((m) => {
    x -= Math.sin(((m.angle.x - porteur) * Math.PI) / 180) * pas
    return x
  })
}

export function endormie(mailles: readonly Maille[], places: readonly number[]): boolean {
  return mailles.every(
    (m, i) =>
      Math.abs(m.y.x - (places[i] ?? 0)) < 0.5 &&
      Math.abs(m.y.v) < 1.5 &&
      Math.abs(m.angle.x) + Math.abs(m.angle.v) < 0.03,
  )
}
