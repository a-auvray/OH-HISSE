/** Comment faire une ligne du programme, en mots : ses séries, sa prise, sa pause, son repos. Sans React. */
import type { SeanceDuJour } from '../../api/types'
import { charge } from '../../commun/format'
import { PRISES } from './modules'

export interface ALaLettre {
  series: number
  reps?: number | null
  methode?: string | null
  prise?: string | null
  duree_s?: number | null
  pause_s?: number | null
  repos_s?: number | null
}

/** « 45 s », « 3 min », « 2 min 30 ». */
export function enTemps(secondes: number): string {
  if (secondes < 60) return `${secondes} s`
  const reste = secondes % 60
  return `${Math.floor(secondes / 60)} min${reste ? ` ${String(reste).padStart(2, '0')}` : ''}`
}

/** Ce que demande une série : « 5 » répétitions, ou « 17 s » à tenir. */
export const parSerie = (l: Omit<ALaLettre, 'series'>): string =>
  l.methode === 'maintien' ? (l.duree_s ? `${l.duree_s} s` : 'maintien') : String(l.reps ?? '?')

/** « 3 × 5 », « 2 × 17 s ». */
export const enSeries = (l: ALaLettre, signe = ' × '): string => `${l.series}${signe}${parSerie(l)}`

export const nomDeLaPrise = (prise: string | null | undefined): string | null =>
  PRISES.find((p) => p.valeur === prise)?.nom.toLowerCase() ?? null

/** « prise supination », « pause 2 s », « repos 3 min » : rien de ce que le programme ne dit pas. */
export function consignesDe(l: Omit<ALaLettre, 'series'>): { quoi: string; valeur: string }[] {
  const prise = nomDeLaPrise(l.prise)
  return [
    ...(prise ? [{ quoi: 'prise', valeur: prise }] : []),
    ...(l.pause_s ? [{ quoi: 'pause', valeur: enTemps(l.pause_s) }] : []),
    ...(l.repos_s ? [{ quoi: 'repos', valeur: enTemps(l.repos_s) }] : []),
  ]
}

export const consignesEnMots = (l: Omit<ALaLettre, 'series'>): string[] =>
  consignesDe(l).map((c) => `${c.quoi} ${c.valeur}`)

type Renfo = NonNullable<SeanceDuJour['renfo']>[number]

/** « Curl marteau, 3 séries de 12 (repos 1 min) » */
export function direRenfo(r: Renfo): string {
  const rappels = consignesEnMots({ pause_s: r.pause_s ?? null, repos_s: r.repos_s ?? null })
  return (
    `${r.exercice}, ${r.series} série${r.series > 1 ? 's' : ''}${r.reps ? ` de ${r.reps}` : ''}` +
    (rappels.length ? ` (${rappels.join(', ')})` : '')
  )
}

type Palier = NonNullable<SeanceDuJour['echauffement']>[number]

/** « 2 × 3 au poids du corps », « 3 reps à +30 kg », « 10 s à +5 kg » */
function direPalier(p: Palier): string {
  const fois =
    p.reps == null && p.methode !== 'maintien'
      ? `${p.series} série${p.series > 1 ? 's' : ''}`
      : p.series > 1
        ? enSeries(p)
        : `${parSerie(p)}${p.methode === 'maintien' ? '' : ` rep${p.reps === 1 ? '' : 's'}`}`
  const poids = p.renfo
    ? ''
    : p.charge_kg == null
      ? ' au ressenti'
      : p.charge_kg === 0 && !p.charge_externe
        ? ' au poids du corps'
        : ` à ${charge(p.charge_kg, p.charge_externe)}`
  return [`${fois}${poids}`, ...consignesEnMots(p)].join(', ')
}

/** L'échauffement, exercice par exercice, dans l'ordre du programme. */
export function echauffementParExercice(paliers: readonly Palier[]): { nom: string; series: string[] }[] {
  const exercices: { id: number; nom: string; series: string[] }[] = []
  for (const p of paliers) {
    const dernier = exercices.at(-1)
    if (dernier?.id === p.exercice_id) dernier.series.push(direPalier(p))
    else exercices.push({ id: p.exercice_id, nom: p.exercice, series: [direPalier(p)] })
  }
  return exercices
}
