import { aujourdhui } from '../../commun/format'

interface Levee {
  charge_kg: number
  date: string
  seance_id: number
}
interface Max {
  exercice_id: number
  actuel?: Levee | null
  precedents: readonly Levee[]
}

const MEMOIRE = 'oh-hisse.max-vus.v1'
/** Un max reste une nouvelle deux semaines. */
const JOURS = 14

/** Un max battu il y a peu : de combien, ou `null` si c'est le premier. `undefined` : rien de neuf. */
export function maxBattu({ actuel, precedents }: Max, jour = aujourdhui()): number | null | undefined {
  if (!actuel) return undefined
  const age = (Date.parse(jour) - Date.parse(actuel.date)) / 864e5
  if (age < 0 || age > JOURS) return undefined
  if (!precedents.length) return null
  const gain = actuel.charge_kg - Math.max(...precedents.map((p) => p.charge_kg))
  return gain > 0 ? Math.round(gain * 100) / 100 : undefined
}

function lire(): Record<string, unknown> {
  try {
    const lu: unknown = JSON.parse(localStorage.getItem(MEMOIRE) ?? '{}')
    return lu && typeof lu === 'object' ? (lu as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

/** Vrai la première fois qu'on regarde ce max. */
export const jamaisVu = ({ exercice_id, actuel }: Max) => !!actuel && lire()[exercice_id] !== actuel.seance_id

export function retenir({ exercice_id, actuel }: Max) {
  if (!actuel) return
  try {
    localStorage.setItem(MEMOIRE, JSON.stringify({ ...lire(), [exercice_id]: actuel.seance_id }))
  } catch {
    // Stockage fermé : la chute se rejouera, rien de grave.
  }
}
