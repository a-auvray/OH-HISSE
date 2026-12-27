import type { PeriodeColoree } from '../../api/types'
import { dureeEnJours } from './periodes'

/** Un morceau de période sur une semaine du calendrier : il part d'un jour et en couvre `jours`. */
export interface Ruban {
  periode: PeriodeColoree
  /** Premier jour couvert cette semaine. */
  de: string
  jours: number
  /** Deux périodes le même jour ne se recouvrent pas : chacune a sa piste, 0 en bas. */
  piste: number
  /** Faux si la période a commencé une semaine plus tôt. */
  commence: boolean
  /** Faux si elle continue la semaine d'après. */
  finit: boolean
}

/**
 * Les périodes d'une semaine, chacune en un seul ruban : son nom s'y lit d'un trait, au lieu d'être coupé à
 * la largeur d'une case.
 */
export function rubansDeLaSemaine(periodes: readonly PeriodeColoree[], semaine: readonly string[]): Ruban[] {
  const lundi = semaine[0] ?? ''
  const dimanche = semaine.at(-1) ?? ''
  /** Dernier jour pris sur chaque piste. */
  const pistes: string[] = []
  return periodes
    .filter((p) => p.debut <= dimanche && p.fin >= lundi)
    .sort((a, b) => a.debut.localeCompare(b.debut) || dureeEnJours(b) - dureeEnJours(a))
    .map((periode) => {
      const de = periode.debut < lundi ? lundi : periode.debut
      const a = periode.fin > dimanche ? dimanche : periode.fin
      const libre = pistes.findIndex((occupee) => occupee < de)
      const piste = libre === -1 ? pistes.length : libre
      pistes[piste] = a
      return {
        periode,
        de,
        jours: dureeEnJours({ debut: de, fin: a }),
        piste,
        commence: periode.debut >= lundi,
        finit: periode.fin <= dimanche,
      }
    })
}

/** Combien de pistes sont prises ce jour-là, vides comprises : la place à garder sous les séances. */
export function pistesDuJour(rubans: readonly Ruban[], semaine: readonly string[], iso: string): number {
  const jour = semaine.indexOf(iso)
  return rubans.reduce((n, r) => {
    const depart = semaine.indexOf(r.de)
    return jour >= depart && jour < depart + r.jours ? Math.max(n, r.piste + 1) : n
  }, 0)
}
