/** Les séries d'une séance, regroupées en lignes courtes : « 3×5 +22 kg, effort 9 · 8 · 8 ». */
import type { SeanceLue } from '../../../../api/types'
import { kg, nombre } from '../../../../commun/format'
import {
  groupesDeSeries,
  natureDuGroupe,
  prisesDuCluster,
} from '../../../../espaces/streetlifting/detailDeSeance'
import { enSeries, enTemps } from '../../../../espaces/streetlifting/execution'
import { METHODES } from '../../../../espaces/streetlifting/modules'

type Serie = SeanceLue['series'][number]

export interface Lot {
  cle: number
  exercice_id: number
  /** La première ligne d'un exercice écrit son nom ; les suivantes s'en passent. */
  nomme: boolean
  /** « échauffement » ou « tentative ». */
  nature: string | null
  fois: string
  kg: number
  echec: boolean
  /** Ce qui précise la série : méthode, prises, effort, ce qui était prévu. */
  details: string[]
}

/** « +22,5 kg », « 85 kg », ou « sans lest » : zéro kilo ne dirait rien. */
export function chargeEnMots(valeur: number | null | undefined, externe: boolean): string {
  if (valeur == null) return ''
  if (externe) return kg(valeur)
  return valeur === 0 ? 'sans lest' : `+${kg(valeur)}`
}

const A_COMPARER = [
  'reps',
  'duree_s',
  'duree_prevue_s',
  'lest_kg',
  'echec',
  'methode',
  'prise',
  'pause_s',
  'menton',
  'reps_prevues',
  'lest_prevu_kg',
] as const
const memesValeurs = (a: Serie, b: Serie) =>
  A_COMPARER.every((k) => (a[k] ?? null) === (b[k] ?? null)) && String(a.prises) === String(b.prises)

/** « effort 8 », ou chaque série quand elles diffèrent : « effort 7,5 · 8 · 8 ». */
function effort(series: readonly Serie[]): string | null {
  const notes = series.map((s) => s.rpe ?? null)
  const donnees = new Set(notes.filter((r) => r !== null))
  if (donnees.size === 0) return null
  // Notée une fois pour toutes les séries, elle ne laisse pas de trou derrière elle.
  return `effort ${donnees.size === 1 ? nombre([...donnees][0]!) : notes.map((r) => (r === null ? '?' : nombre(r))).join(' · ')}`
}

function prevu(s: Serie, externe: boolean): string | null {
  const tenue = s.methode === 'maintien'
  const voulu = tenue ? s.duree_prevue_s : s.reps_prevues
  if (voulu == null) return null
  if (voulu === (tenue ? s.duree_s : s.reps) && s.lest_prevu_kg === s.lest_kg) return 'comme prévu'
  const poids = s.lest_prevu_kg == null ? '?' : chargeEnMots(s.lest_prevu_kg, externe)
  return tenue ? `prévu ${voulu} s ${poids}` : `prévu ${voulu} × ${poids}`
}

export function lotsDe(series: readonly Serie[], externe: (id: number) => boolean): Lot[] {
  const lots: Lot[] = []
  for (const g of groupesDeSeries(series)) {
    const paquets: Serie[][] = []
    for (const s of g.series) {
      const dernier = paquets.at(-1)
      if (dernier && memesValeurs(dernier[0]!, s)) dernier.push(s)
      else paquets.push([s])
    }
    paquets.forEach((paquet, i) => {
      const s = paquet[0]!
      const prises = prisesDuCluster(s)
      const seule = prises && new Set(prises).size === 1 ? prises[0]! : prises?.join(' · ')
      lots.push({
        cle: s.id,
        exercice_id: g.exercice_id,
        nomme: i === 0 && lots.at(-1)?.exercice_id !== g.exercice_id,
        nature: i === 0 ? natureDuGroupe(g) : null,
        fois: enSeries({ ...s, series: paquet.length }, '×'),
        kg: s.lest_kg,
        echec: s.echec,
        details: [
          METHODES.find((m) => m.valeur === s.methode)?.nom.toLowerCase(),
          seule ?? s.prise,
          s.pause_s ? `pause ${enTemps(s.pause_s)}` : null,
          s.menton && `menton ${s.menton}`,
          effort(paquet),
          prevu(s, externe(g.exercice_id)),
        ].filter((x): x is string => !!x),
      })
    })
  }
  return lots
}
