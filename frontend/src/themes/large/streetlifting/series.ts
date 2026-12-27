import { useCallback, useMemo, useState } from 'react'

import type { SeanceDuJour } from '../../../api/types'

/** Une série de la séance, dans l'ordre où on la fait. */
export interface Serie {
  cle: string
  /** Rang de l'exercice dans la séance, et de la série dans l'exercice. */
  exercice: number
  rang: number
  reps: number
  /** Ce qu'elle fait hisser en tout, poids du corps compris ; null si la charge n'est pas connue. */
  kg: number | null
}

/** La séance, série par série. Une charge ou un poids inconnu reste inconnu : rien n'est inventé. */
export function seriesDe({ propositions, poids }: Pick<SeanceDuJour, 'propositions' | 'poids'>): Serie[] {
  return propositions.flatMap((p, exercice) => {
    const porte = p.charge_externe ? 0 : (poids?.kg ?? null)
    const kg = p.lest_kg === null || porte === null ? null : (porte + p.lest_kg) * p.reps
    return Array.from({ length: p.series }, (_, rang) => ({
      cle: `${exercice}-${p.exercice_id}-${rang}`,
      exercice,
      rang,
      reps: p.reps,
      kg,
    }))
  })
}

export const hisses = (series: readonly Serie[]): number => series.reduce((n, s) => n + (s.kg ?? 0), 0)

const MEMOIRE = 'oh-hisse.seance-hissee.v1'

function relire(seance: string): string[] {
  try {
    const garde = JSON.parse(localStorage.getItem(MEMOIRE) ?? 'null') as {
      seance?: string
      faites?: unknown
    } | null
    return garde?.seance === seance && Array.isArray(garde.faites) ? garde.faites.map(String) : []
  } catch {
    return []
  }
}

/**
 * Les séries cochées pendant la séance. C'est un pense-bête : il survit à un rechargement et s'efface de
 * lui-même quand la séance change. L'enregistrement, lui, se fait dans la saisie.
 */
export function useSeriesHissees(seance: string, series: readonly Serie[]) {
  const [faites, setFaites] = useState<readonly string[]>(() => relire(seance))
  const hissees = useMemo(() => {
    const connues = new Set(series.map((s) => s.cle))
    return new Set(faites.filter((c) => connues.has(c)))
  }, [faites, series])

  const basculer = useCallback(
    (cle: string) =>
      setFaites((avant) => {
        const apres = avant.includes(cle) ? avant.filter((c) => c !== cle) : [...avant, cle]
        try {
          localStorage.setItem(MEMOIRE, JSON.stringify({ seance, faites: apres }))
        } catch {
          // Stockage refusé : les coches vivent le temps de la page.
        }
        return apres
      }),
    [seance],
  )
  return { hissees, basculer, prochaine: series.find((s) => !hissees.has(s.cle)) ?? null }
}
