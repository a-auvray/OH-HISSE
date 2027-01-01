import type { BlocLu, TypeSeance } from '../../api/types'
import { depuisIso } from '../../commun/format'

export type EtatSeance = 'faite' | 'prevue' | 'retard' | 'abandonnee'

/** Une séance d'un programme, telle qu'une ligne de temps la montre. */
export interface SeancePlacee {
  /** Son rang dans le programme (pour un programme en cycles, le même rang revient à chaque cycle). */
  rang: number
  titre: string
  type: TypeSeance | null
  etat: EtatSeance
  /** Le jour où elle a été faite, sinon celui où elle est prévue ; null pour un programme sans dates. */
  date: string | null
  /** Sa place entre la première (0) et la dernière (1). */
  x: number
  /** Combien d'autres sont déjà posées ce même jour. */
  pile: number
}

/** L'état d'une séance du modèle : faite à chaque cycle, abandonnée, en retard si son dernier jour est passé. */
function etatDe(bloc: BlocLu, rang: number, cycle: number, aujourdhui: string): EtatSeance {
  const faites = (bloc.faites ?? []).filter((f) => f.rang_modele === rang).length
  if (faites > cycle) return 'faite'
  if ((bloc.changements ?? []).some((c) => c.rang_modele === rang && c.abandonnee)) return 'abandonnee'
  const s = bloc.seances[rang]
  const limite = s?.date_fin ?? s?.date
  return bloc.cycles === 1 && !bloc.fin && limite && limite < aujourdhui ? 'retard' : 'prevue'
}

const jour = (iso: string) => depuisIso(iso).getTime()

/** Place entre 0 et 1 : selon la date si toutes en ont une, sinon à intervalles réguliers. */
function placer(seances: Omit<SeancePlacee, 'x' | 'pile'>[]): SeancePlacee[] {
  const temps = seances.map((s) => (s.date ? jour(s.date) : null))
  const dates = temps.filter((t) => t !== null)
  const [debut, fin] = [Math.min(...dates), Math.max(...dates)]
  const datees = dates.length === seances.length && fin > debut
  const vues = new Map<string, number>()
  return seances.map((s, i) => {
    const pile = s.date ? (vues.get(s.date) ?? 0) : 0
    if (s.date) vues.set(s.date, pile + 1)
    const x = datees ? (temps[i]! - debut) / (fin - debut) : seances.length > 1 ? i / (seances.length - 1) : 0
    return { ...s, x, pile: datees ? pile : 0 }
  })
}

/** Où en est aujourd'hui sur la même ligne, ou null s'il n'y est pas (avant, après, ou sans dates). */
export function placeDuJour(seances: readonly SeancePlacee[], aujourdhui: string): number | null {
  const dates = seances.flatMap((s) => (s.date ? [jour(s.date)] : []))
  const [debut, fin] = [Math.min(...dates), Math.max(...dates)]
  const x = (jour(aujourdhui) - debut) / (fin - debut)
  return dates.length === seances.length && fin > debut && x >= 0 && x <= 1 ? x : null
}

/** Les séances du programme, une fois chacune, comme la page Blocs les liste. */
export function seancesDuModele(bloc: BlocLu, aujourdhui: string): SeancePlacee[] {
  return placer(
    bloc.seances.map((s, rang) => {
      const faite = (bloc.faites ?? []).findLast((f) => f.rang_modele === rang)
      const etat = etatDe(bloc, rang, bloc.cycles - 1, aujourdhui)
      return {
        rang,
        titre: s.titre ?? s.nom,
        type: s.type_seance ?? null,
        etat,
        date: (etat === 'faite' ? faite?.date : etat === 'retard' ? s.date_fin : null) ?? s.date ?? null,
      }
    }),
  )
}

/** La prochaine à faire : la première qui n'est ni faite ni abandonnée. Aucune dans un programme clos. */
export function prochaineSeance(bloc: BlocLu, aujourdhui: string): SeancePlacee | undefined {
  if (bloc.fin) return undefined
  return toutesLesSeances(bloc, aujourdhui).find((s) => s.etat === 'prevue' || s.etat === 'retard')
}

/** Toutes les séances à faire, cycle après cycle. Sans cycles, ce sont celles du modèle. */
export function toutesLesSeances(bloc: BlocLu, aujourdhui: string): SeancePlacee[] {
  if (bloc.cycles <= 1) return seancesDuModele(bloc, aujourdhui)
  return placer(
    Array.from({ length: bloc.cycles * bloc.seances.length }, (_, i) => {
      const rang = i % bloc.seances.length
      const s = bloc.seances[rang]!
      return {
        rang,
        titre: s.titre ?? s.nom,
        type: s.type_seance ?? null,
        etat: etatDe(bloc, rang, Math.floor(i / bloc.seances.length), aujourdhui),
        date: null,
      }
    }),
  )
}
