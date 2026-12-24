import { borne, lisse } from '../monde/lumiere'
import type { Point } from '../pieces/torons'

/** Assez de points pour que la corde reste souple d'une forme à l'autre. */
const BRINS = 200

/** Autant de points, à distance égale le long de la corde : deux formes se répondent alors brin par brin. */
export function repartir(trace: readonly Point[], n = BRINS): Point[] {
  const premier = trace[0]
  if (!premier) return []
  const cumul = [0]
  for (let i = 1; i < trace.length; i++)
    cumul.push(cumul[i - 1]! + Math.hypot(trace[i]![0] - trace[i - 1]![0], trace[i]![1] - trace[i - 1]![1]))
  const total = cumul.at(-1)!
  if (!total) return Array.from({ length: n + 1 }, () => premier)
  let k = 1
  return Array.from({ length: n + 1 }, (_, i) => {
    const d = (total * i) / n
    while (k < trace.length - 1 && cumul[k]! < d) k++
    const long = cumul[k]! - cumul[k - 1]! || 1
    const t = borne((d - cumul[k - 1]!) / long)
    const [ax, ay] = trace[k - 1]!
    const [bx, by] = trace[k]!
    return [ax + (bx - ax) * t, ay + (by - ay) * t] as const
  })
}

/**
 * Entre deux formes, la corde se détend, se déplace, puis se tend d'un coup et vibre un peu. `t` de 0 à 1 ;
 * à 1, c'est exactement la nouvelle forme.
 */
export function entreDeux(de: readonly Point[], a: readonly Point[], t: number, mou: number): Point[] {
  const avance = lisse(0.1, 0.66, t)
  const creux = mou * Math.sin(Math.PI * borne(t / 0.66)) ** 2
  const vibre = t < 0.6 ? 0 : mou * 0.16 * Math.sin((t - 0.6) * 46) * (1 - (t - 0.6) / 0.4) ** 2
  return a.map(([bx, by], i) => {
    const [ax, ay] = de[i]!
    const p = i / (a.length - 1)
    const ventre = Math.sin(Math.PI * p)
    return [ax + (bx - ax) * avance, ay + (by - ay) * avance + creux * ventre + vibre * ventre] as const
  })
}
