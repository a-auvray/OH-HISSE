/** Logique du calendrier et de l'analyse (le temps qui passe), sans React. */
import type { BlocLu, PointEvolution } from '../../api/types'
import { dateCourte, depuisIso, isoLocal, nombre } from '../../commun/format'

export const TYPES_BLOC = {
  force: 'Force',
  volume: 'Volume',
  deload: 'Deload',
  specifique: 'Spécifique',
} as const

/** Semaines (du lundi au dimanche) qui couvrent le mois `mois` (0 = janvier). */
export function grilleDuMois(annee: number, mois: number): string[][] {
  const premier = new Date(annee, mois, 1, 12)
  const decalage = (premier.getDay() + 6) % 7 // lundi = 0
  const debut = new Date(annee, mois, 1 - decalage, 12)
  const semaines: string[][] = []
  const jour = new Date(debut)
  do {
    const semaine: string[] = []
    for (let i = 0; i < 7; i++) {
      semaine.push(isoLocal(jour))
      jour.setDate(jour.getDate() + 1)
    }
    semaines.push(semaine)
  } while (jour.getMonth() === mois)
  return semaines
}

/** Ce dont le calendrier a besoin d'un bloc. */
export type PeriodeBloc = Pick<BlocLu, 'id' | 'nom' | 'type' | 'debut' | 'fin' | 'actif'>

/** Le bloc qui couvre ce jour (le plus récent l'emporte en cas de chevauchement). */
export function blocDuJour<B extends PeriodeBloc>(
  blocs: B[],
  iso: string,
  aujourdhui: string,
): B | undefined {
  return blocs
    .filter((b) => {
      const fin = b.fin ?? (b.actif ? aujourdhui : null)
      return b.debut <= iso && (fin === null || iso <= fin)
    })
    .sort((a, b) => b.debut.localeCompare(a.debut))[0]
}

export type Periode = 'seance' | 'semaine' | 'mois'
export type Metrique = 'e1rm_lest_kg' | 'charge_max_kg' | 'tonnage_kg' | 'series' | 'reps' | 'rpe_moyen'

/** Ce à quoi une séance se compare : le type du calendrier, le cluster mis à part. */
export type Nature = NonNullable<PointEvolution['natures']>[number]['nature']

export interface Point {
  /** Date représentative (séance, lundi de la semaine, 1er du mois). */
  date: string
  valeur: number
  seances: number
  /** Ce qui a été fait ce jour-là : « 3×5 · RPE 8,3 ». */
  detail?: string
  /** La semaine ou le mois n'est pas terminé : sa barre va encore monter. */
  enCours?: boolean
  periode?: Periode
}

function cle(iso: string, periode: Periode): string {
  if (periode === 'seance') return iso
  if (periode === 'mois') return `${iso.slice(0, 7)}-01`
  const d = depuisIso(iso)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return isoLocal(d)
}

/** Le début de la semaine ou du mois suivant. */
export function suivante(iso: string, periode: Periode): string {
  const d = depuisIso(iso)
  if (periode === 'mois') d.setMonth(d.getMonth() + 1)
  else d.setDate(d.getDate() + 7)
  return isoLocal(d)
}

/**
 * Regroupe les points d'évolution par période. Le 1RM garde le meilleur de
 * la période, le RPE sa moyenne, le reste s'additionne.
 */
export function agreger(points: PointEvolution[], metrique: Metrique, periode: Periode): Point[] {
  return regrouper(
    points.map((p) => ({ date: p.date, valeur: p[metrique] })),
    metrique,
    periode,
  )
}

interface Mesure {
  date: string
  valeur: number | null | undefined
  detail?: string
}

function regrouper(mesures: Mesure[], metrique: Metrique, periode: Periode): Point[] {
  const groupes = new Map<string, { valeurs: number[]; details: string[] }>()
  for (const m of mesures) {
    if (m.valeur === null || m.valeur === undefined) continue
    const k = cle(m.date, periode)
    const groupe = groupes.get(k) ?? { valeurs: [], details: [] }
    groupe.valeurs.push(m.valeur)
    if (m.detail) groupe.details.push(m.detail)
    groupes.set(k, groupe)
  }
  return [...groupes.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, { valeurs, details }]) => {
      let valeur: number
      if (metrique === 'e1rm_lest_kg' || metrique === 'charge_max_kg') valeur = Math.max(...valeurs)
      else if (metrique === 'rpe_moyen') valeur = valeurs.reduce((s, v) => s + v, 0) / valeurs.length
      else valeur = valeurs.reduce((s, v) => s + v, 0)
      const detail = details.length === 1 ? details[0] : undefined
      return {
        date,
        valeur: Math.round(valeur * 10) / 10,
        seances: valeurs.length,
        ...(periode === 'seance' ? {} : { periode }),
        ...(detail ? { detail } : {}),
      }
    })
}

/**
 * Une courbe d'une seule nature de séance : relier un cluster à +30 kg, du volume à +12,5 kg et une séance
 * au poids du corps dessinait des dents de scie qui ne disaient rien.
 */
export function agregerNature(
  points: PointEvolution[],
  metrique: 'charge_max_kg' | 'rpe_moyen',
  periode: Periode,
  nature: Nature | null,
): Point[] {
  const mesures = points.flatMap((p) =>
    (p.natures ?? [])
      .filter((n) => n.nature === nature)
      .map((n) => {
        const charge = n.charge_max_kg
        const fait =
          charge === null
            ? 'rien de réussi'
            : charge === 0
              ? 'sans lest'
              : `à ${nombre(charge)} kg${p.charge_externe ? '' : ' de lest'}`
        const autre =
          metrique === 'rpe_moyen' ? fait : n.rpe_moyen === null ? 'sans RPE' : `RPE ${nombre(n.rpe_moyen)}`
        return { date: p.date, valeur: n[metrique], detail: `${n.format} · ${autre}` }
      }),
  )
  return regrouper(mesures, metrique, periode)
}

/**
 * Le travail total, semaine par semaine (ou mois par mois), jusqu'à aujourd'hui : une semaine sans séance est
 * une barre à zéro, sinon le trou ne se verrait pas.
 */
export function cumuler(
  points: PointEvolution[],
  metrique: 'tonnage_kg' | 'series' | 'reps',
  periode: 'semaine' | 'mois',
  aujourdhui: string,
): Point[] {
  const faits = agreger(points, metrique, periode)
  const premier = faits[0]
  if (!premier) return []
  const courante = cle(aujourdhui, periode)
  const parDate = new Map(faits.map((p) => [p.date, p] as const))
  const derniere = faits.at(-1)?.date ?? courante
  const fin = derniere > courante ? derniere : courante
  const resultat: Point[] = []
  for (let date = premier.date; date <= fin; date = suivante(date, periode)) {
    const point = parDate.get(date) ?? { date, valeur: 0, seances: 0, periode }
    resultat.push(date === courante ? { ...point, enCours: true } : point)
  }
  return resultat
}

/** Les natures présentes, la plus fréquente d'abord : c'est elle qui a le plus à comparer. */
export function naturesFaites(
  points: PointEvolution[],
  metrique: 'charge_max_kg' | 'rpe_moyen',
): { id: Nature; seances: number }[] {
  const compte = new Map<Nature, number>()
  for (const p of points)
    for (const n of p.natures ?? []) {
      if (n[metrique] === null) continue
      // Au poids du corps, la charge vaut toujours zéro : rien à tracer.
      if (metrique === 'charge_max_kg' && n.nature === 'poids_de_corps') continue
      compte.set(n.nature, (compte.get(n.nature) ?? 0) + 1)
    }
  return [...compte.entries()].map(([id, seances]) => ({ id, seances })).sort((a, b) => b.seances - a.seances)
}

/** « 12 déc. », « semaine du 7 déc. · 2 séances », « 12 déc. · 4×6 · RPE 7,9 ». */
export function legendePoint(p: Point): string {
  const quand =
    p.periode === 'semaine'
      ? `semaine du ${dateCourte(p.date)}`
      : p.periode === 'mois'
        ? depuisIso(p.date).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
        : dateCourte(p.date)
  const seances = p.seances === 0 ? 'aucune séance' : p.seances > 1 ? `${p.seances} séances` : null
  return [quand, seances, p.detail, p.enCours ? 'en cours' : null].filter(Boolean).join(' · ')
}

/** Au-delà, la liste des séances d'un programme défile dans son cadre. */
export const SEANCES_VISIBLES = 8

/** Au-delà, les crans d'avancement deviennent invisibles : chacun représente alors plusieurs séances. */
const CRANS_MAX = 24

/** Les crans de l'avancement d'un bloc : un par séance, ou vingt-quatre pour un programme de plusieurs mois. */
export function cransDuBloc(numero: number, total: number): ('fait' | 'courant' | 'a-venir')[] {
  const nombre = Math.min(total, CRANS_MAX)
  const courant = Math.floor(((numero - 1) * nombre) / total)
  return Array.from({ length: nombre }, (_, i) =>
    i < courant ? 'fait' : i === courant ? 'courant' : 'a-venir',
  )
}
