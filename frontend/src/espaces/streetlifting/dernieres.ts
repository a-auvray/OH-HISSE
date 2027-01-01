import type { SeanceLue } from '../../api/types'
import { depuisSeance, type Groupe, type Module, moduleDe } from './formulaire'

/** Ce qui a été fait la dernière fois pour un exercice, dans un même module. */
export interface DerniereFois {
  date: string
  exercice_id: number
  groupe: Groupe
}

export interface DernierRenfo {
  date: string
  series: number
}

/** Les séances d'avant (ou du même jour que) la date, de la plus récente à la plus ancienne, sans celle qu'on modifie. */
export const dAvant = (seances: readonly SeanceLue[], date: string, sauf?: number): SeanceLue[] =>
  seances
    .filter((s) => s.date <= date && s.id !== sauf)
    .toSorted((a, b) => b.date.localeCompare(a.date) || b.id - a.id)

/**
 * La dernière fois dans ce module : pour un exercice précis, ou le premier du module dans la dernière séance qui
 * l'a travaillé. Une force et un volume du même exercice ne se comparent pas : on ne passe pas de l'un à l'autre.
 */
export function derniereFois(
  avant: readonly SeanceLue[],
  module: Module,
  categorie: (exerciceId: number) => string | undefined,
  exerciceId?: number,
): DerniereFois | null {
  for (const seance of avant) {
    const groupe = depuisSeance(seance).groupes.find(
      (g) =>
        moduleDe(g, categorie(g.exercice_id)) === module &&
        (exerciceId === undefined || g.exercice_id === exerciceId),
    )
    if (groupe) return { date: seance.date, exercice_id: groupe.exercice_id, groupe }
  }
  return null
}

export function dernierRenfo(avant: readonly SeanceLue[], exerciceId: number): DernierRenfo | null {
  for (const seance of avant) {
    const ligne = seance.renfo.find((r) => r.exercice_id === exerciceId)
    if (ligne) return { date: seance.date, series: ligne.series }
  }
  return null
}
