/** Ce qu'une séance faite raconte, série par série, sans React. */
import type { SeanceLue } from '../../api/types'

type Serie = SeanceLue['series'][number]

export interface GroupeDeSeries {
  exercice_id: number
  /** Échauffement d'un test : présenté à part de la tentative. */
  montee: boolean
  series: Serie[]
}

export const titreDe = (s: Pick<SeanceLue, 'titre' | 'nom'>): string => s.titre ?? s.nom ?? 'Séance'

/** Les séries qui se suivent sur le même exercice, l'échauffement à part. */
export function groupesDeSeries(series: readonly Serie[]): GroupeDeSeries[] {
  const groupes: GroupeDeSeries[] = []
  for (const s of series) {
    const dernier = groupes.at(-1)
    const montee = s.type_serie === 'montee'
    if (dernier?.exercice_id === s.exercice_id && dernier.montee === montee) dernier.series.push(s)
    else groupes.push({ exercice_id: s.exercice_id, montee, series: [s] })
  }
  return groupes
}

/** « échauffement », « tentative », ou rien : une série de travail se passe de mot. */
export const natureDuGroupe = (g: GroupeDeSeries): string | null =>
  g.montee ? 'échauffement' : g.series[0]?.module === 'test' ? 'tentative' : null

/** La prise de chaque répétition d'un cluster ; null si la série n'en est pas un, ou si rien n'est noté. */
export function prisesDuCluster(s: Serie): string[] | null {
  if (s.methode !== 'cluster' || !(s.prises ?? s.prise)) return null
  return (s.prises ?? Array.from({ length: s.reps }, () => s.prise)).map((p) => p ?? 'non précisée')
}
