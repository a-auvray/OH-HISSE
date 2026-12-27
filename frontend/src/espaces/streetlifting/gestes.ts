/**
 * Les gestes de la saisie sur les séries d'un exercice, sans React : la page commune et celle du Large font
 * la même chose de la même façon.
 */
import { ajusterBackoffs, type Groupe, type LigneSerie, ligneVide, recopier } from './formulaire'
import { aUnePrise } from './modules'

/** Écrit une valeur dans une série ; les suivantes pas encore faites la recopient, les back-off se recalculent. */
export function saisirDansSerie(
  series: LigneSerie[],
  cle: string,
  champ: 'reps' | 'lest',
  valeur: string,
  externe: boolean,
  poidsKg: number | null,
): LigneSerie[] {
  const apres = recopier(series, cle, champ, valeur)
  const duTop = champ === 'lest' && series[0]?.cle === cle
  return duTop ? ajusterBackoffs(apres, externe, poidsKg) : apres
}

/** Une série de plus, comme la dernière. Après des back-off, la série ajoutée en est un de plus. */
export function ajouterSerie(groupe: Groupe): Groupe {
  const derniere = groupe.series.at(-1)
  const typeSerie = derniere?.typeSerie ?? 'travail'
  return { ...groupe, series: [...groupe.series, { ...ligneVide(derniere), typeSerie }] }
}

export const retirerSerie = (groupe: Groupe, cle: string): Groupe => ({
  ...groupe,
  series: groupe.series.filter((s) => s.cle !== cle),
})

export const changerSerie = (groupe: Groupe, cle: string, modif: Partial<LigneSerie>): Groupe => ({
  ...groupe,
  series: groupe.series.map((s) => (s.cle === cle ? { ...s, ...modif } : s)),
})

/** Une prise n'a de sens que sur les tractions : elle ne suit pas vers un autre exercice. */
export function changerExercice(groupe: Groupe, exerciceId: number, slug: string | undefined): Groupe {
  return {
    ...groupe,
    exercice_id: exerciceId,
    series: aUnePrise(slug) ? groupe.series : groupe.series.map((s) => ({ ...s, prise: null, prises: null })),
  }
}
