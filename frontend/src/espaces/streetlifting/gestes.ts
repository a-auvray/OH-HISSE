/**
 * Les gestes de la saisie sur les séries d'un exercice, sans React : la page commune et celle du Large font
 * la même chose de la même façon.
 */
import {
  ajusterBackoffs,
  type Groupe,
  type LigneSerie,
  ligneVide,
  type Menton,
  type Methode,
  porteUnMenton,
  recopier,
  type TypeSerie,
} from './formulaire'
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
  const duTop = champ === 'lest' && series.find((s) => s.typeSerie !== 'montee')?.cle === cle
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

/**
 * Passer à un maintien fait compter en secondes : elles restent à dire, sauf si le programme les donne. En sortir
 * ramène aux répétitions ; quitter la méthode « pause » enlève la pause.
 */
export const changerMethode = (groupe: Groupe, methode: Methode | null): Groupe => ({
  ...groupe,
  methode,
  ...(groupe.methode === 'pause' && methode !== 'pause' && { pause: null }),
  series:
    methode === 'maintien'
      ? groupe.series.map((s) =>
          s.typeSerie === 'montee' ? s : { ...s, duree: s.duree ?? String(s.prevu?.duree ?? '') },
        )
      : groupe.series.map((s) => (s.typeSerie === 'montee' ? s : { ...s, duree: undefined })),
})

/** Travail, plus légère ou échauffement. Une série tenue le reste. */
export const changerType = (groupe: Groupe, cle: string, typeSerie: TypeSerie): Groupe =>
  changerSerie(groupe, cle, {
    typeSerie,
    ...(groupe.methode === 'maintien' && {
      duree: groupe.series.find((s) => s.cle === cle)?.duree ?? '',
    }),
  })

/** Le passage du menton, pour une série ou pour toutes celles où il se juge. Le même mot l'efface. */
export function noterMenton(groupe: Groupe, cle: string | null, menton: Menton): Groupe {
  const visees = groupe.series.filter((s) => porteUnMenton(groupe, s) && (cle === null || s.cle === cle))
  const deja = visees.every((s) => s.menton === menton)
  return {
    ...groupe,
    series: groupe.series.map((s) => (visees.includes(s) ? { ...s, menton: deja ? null : menton } : s)),
  }
}

/** La prise et le menton n'ont de sens que sur les tractions : ils ne suivent pas vers un autre exercice. */
export function changerExercice(groupe: Groupe, exerciceId: number, slug: string | undefined): Groupe {
  return {
    ...groupe,
    exercice_id: exerciceId,
    series: aUnePrise(slug)
      ? groupe.series
      : groupe.series.map((s) => ({ ...s, prise: null, prises: null, menton: null })),
  }
}
