export type Point = readonly [number, number]

/** Relie des points par une courbe douce, sans jamais dépasser leurs valeurs (pas de faux creux ni de fausse bosse). */
export function adoucir(points: readonly Point[], pas = 48): Point[] {
  const trace: Point[] = []
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, ay] = points[i]!
    const [bx, by] = points[i + 1]!
    for (let k = i === 0 ? 0 : 1; k <= pas; k++) {
      const t = k / pas
      const doux = t * t * (3 - 2 * t)
      trace.push([ax + (bx - ax) * t, ay + (by - ay) * (t + (doux - t) * 0.75)])
    }
  }
  return trace.length ? trace : [...points]
}

export const chemin = (trace: readonly Point[]): string =>
  trace.length ? `M${trace.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}` : ''

/** Les brins obliques d'un cordage le long d'un tracé : le toron, et la lumière qui l'accroche. */
export function torons(trace: readonly Point[], epaisseur = 13): { toron: string; eclat: string } {
  const e = epaisseur / 13
  const intervalle = 8.2 * e
  let toron = ''
  let eclat = ''
  let parcouru = 0
  let prochain = 0
  for (let i = 1; i < trace.length; i++) {
    const [ax, ay] = trace[i - 1]!
    const dx = trace[i]![0] - ax
    const dy = trace[i]![1] - ay
    const l = Math.hypot(dx, dy)
    if (!l) continue
    const ux = dx / l
    const uy = dy / l
    while (prochain <= parcouru + l) {
      const t = (prochain - parcouru) / l
      const x = ax + dx * t
      const y = ay + dy * t
      const n = (v: number) => v.toFixed(1)
      const [a, k] = [3.6 * e, 4.6 * e]
      toron += `M${n(x - ux * a - uy * k)} ${n(y - uy * a + ux * k)}L${n(x + ux * a + uy * k)} ${n(y + uy * a - ux * k)}`
      eclat += `M${n(x - ux * 1.6 * e - uy * 2.6 * e)} ${n(y - uy * 1.6 * e + ux * 2.6 * e - 1.6 * e)}l${n((ux * 2.6 + uy * 2.4) * e)} ${n((uy * 2.6 - ux * 2.4) * e)}`
      prochain += intervalle
    }
    parcouru += l
  }
  return { toron, eclat }
}
