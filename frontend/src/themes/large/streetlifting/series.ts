import { useCallback, useMemo, useState } from 'react'

import type { SeanceDuJour } from '../../../api/types'
import { aujourdhui } from '../../../commun/format'
import { parSerie } from '../../../espaces/streetlifting/execution'
import { kilosHisses } from '../../../espaces/streetlifting/kilos'

/** Une série de la séance, dans l'ordre où on la fait. */
export interface Serie {
  cle: string
  /** Rang de l'exercice dans la séance, et de la série dans l'exercice. */
  exercice: number
  rang: number
  /** Ce qu'elle demande : « 5 » répétitions, ou « 17 s » à tenir. */
  dit: string
  /** Un maintien ne fait rien monter et redescendre : il compte pour zéro kilo hissé. */
  tenue: boolean
  /** Ce qu'elle fait hisser en tout, avec la part du poids du corps soulevée ; null si une charge est inconnue. */
  kg: number | null
}

/** La séance, série par série. Une charge ou un poids inconnu reste inconnu : rien n'est inventé. */
export function seriesDe({ propositions, poids }: Pick<SeanceDuJour, 'propositions' | 'poids'>): Serie[] {
  return propositions.flatMap((p, exercice) => {
    const tenue = p.methode === 'maintien'
    const kg = tenue ? 0 : kilosHisses(p.reps, p.lest_kg, p, poids?.kg)
    return Array.from({ length: p.series }, (_, rang) => ({
      cle: `${exercice}-${p.exercice_id}-${rang}`,
      exercice,
      rang,
      dit: parSerie(p),
      tenue,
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

/** Sous quel nom une séance garde ses coches. */
export const cleDeSeance = ({ prevue_le, nom }: Pick<SeanceDuJour, 'prevue_le' | 'nom'>) =>
  `${prevue_le ?? aujourdhui()}|${nom}`

/** Les séries déjà cochées de cette séance, pour qui arrive après : la saisie les montre faites. */
export const seriesDejaHissees = (seance: SeanceDuJour): ReadonlySet<string> =>
  new Set(relire(cleDeSeance(seance)))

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
