/** Les périodes coloriées du calendrier (« Pologne : pas de salle ») : à quel jour, à quel endroit d'une courbe. */
import type { PeriodeColoree } from '../../api/types'
import { dateCourte, depuisIso } from '../../commun/format'
import { type Point, suivante } from './chronologie'

export type Couleur = PeriodeColoree['couleur']

export const COULEURS: readonly { id: Couleur; libelle: string }[] = [
  { id: 'turquoise', libelle: 'Turquoise' },
  { id: 'ocre', libelle: 'Ocre' },
  { id: 'rose', libelle: 'Rose' },
  { id: 'lavande', libelle: 'Lavande' },
  { id: 'terre', libelle: 'Terre' },
  { id: 'ardoise', libelle: 'Ardoise' },
]

const JOUR_MS = 24 * 3600 * 1000

export function dureeEnJours({ debut, fin }: Pick<PeriodeColoree, 'debut' | 'fin'>): number {
  return Math.round((depuisIso(fin).getTime() - depuisIso(debut).getTime()) / JOUR_MS) + 1
}

/** « 12 déc. au 20 déc. · 9 jours » */
export function datesDe(p: Pick<PeriodeColoree, 'debut' | 'fin'>): string {
  const jours = dureeEnJours(p)
  return jours === 1 ? dateCourte(p.debut) : `${dateCourte(p.debut)} au ${dateCourte(p.fin)} · ${jours} jours`
}

/** Celles qui touchent [debut, fin], dans l'ordre du calendrier. */
export function periodesEntre(
  periodes: readonly PeriodeColoree[],
  debut: string,
  fin: string,
): PeriodeColoree[] {
  return periodes
    .filter((p) => p.debut <= fin && p.fin >= debut)
    .sort((a, b) => a.debut.localeCompare(b.debut))
}

/** Celles d'un jour, la plus courte d'abord : c'est la plus précise, elle donne sa couleur à la case. */
export function periodesDuJour(periodes: readonly PeriodeColoree[], iso: string): PeriodeColoree[] {
  return periodesEntre(periodes, iso, iso).sort((a, b) => dureeEnJours(a) - dureeEnJours(b))
}

export interface Bande extends Pick<PeriodeColoree, 'id' | 'couleur' | 'libelle'> {
  /** Bords gauche et droit, de 0 à 1 sur la largeur du graphique. */
  de: number
  a: number
}

/**
 * Où dessiner les périodes derrière un graphique. Une courbe suit le temps ; des barres sont régulières, et
 * la bande couvre alors toute semaine ou tout mois que la période touche.
 */
export function bandesDuGraphique(
  periodes: readonly PeriodeColoree[],
  points: readonly Point[],
  barres: boolean,
): Bande[] {
  const premier = points[0]
  const dernier = points.at(-1)
  if (!premier || !dernier) return []

  const place = ({ debut, fin }: PeriodeColoree): [number, number] | null => {
    if (barres) {
      const touches = points.flatMap((p, i) =>
        fin >= p.date && debut < suivante(p.date, p.periode ?? 'semaine') ? [i] : [],
      )
      if (touches.length === 0) return null
      return [(touches[0] ?? 0) / points.length, ((touches.at(-1) ?? 0) + 1) / points.length]
    }
    const [t0, t1] = [depuisIso(premier.date).getTime(), depuisIso(dernier.date).getTime()]
    if (t1 <= t0) return null // un seul point : il n'y a pas d'axe du temps
    const x = (t: number) => Math.min(1, Math.max(0, (t - t0) / (t1 - t0)))
    const bords: [number, number] = [
      x(depuisIso(debut).getTime() - JOUR_MS / 2),
      x(depuisIso(fin).getTime() + JOUR_MS / 2),
    ]
    return bords[1] > bords[0] ? bords : null
  }

  return periodes.flatMap((p) => {
    const bords = place(p)
    return bords ? [{ id: p.id, couleur: p.couleur, libelle: p.libelle, de: bords[0], a: bords[1] }] : []
  })
}
