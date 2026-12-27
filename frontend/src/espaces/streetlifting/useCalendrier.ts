import { useEffect, useMemo, useRef, useState } from 'react'

import { api } from '../../api/client'
import {
  type Exercice,
  messageErreur,
  type PeriodeColoree,
  type SeanceEnRetard,
  type SeanceLue,
  type SeancePrevue,
} from '../../api/types'
import { aujourdhui, dateCourte, depuisIso } from '../../commun/format'
import { type Donnees, exiger, useDonnees } from '../../commun/useDonnees'
import { changerSeance, type Reperee } from './changements'
import { grilleDuMois, type PeriodeBloc } from './chronologie'
import type { Brouillon } from './usePeriode'
import { useColoriage } from './useColoriage'

/** Un jour visé pour une séance, et ce que l'appli en a dit avant de l'y mettre. */
export interface Proposition {
  au: string
  avertissements: string[]
  erreur?: string
}

export interface MoisAffiche {
  annee: number
  mois: number
  /** De quel côté le mois est arrivé : 1 après, -1 avant, 0 au premier affichage. */
  sens: number
  /** Change à chaque mois affiché. */
  tour: number
}

const VIDE: never[] = []
const liste = <T>(d: Donnees<T[]>): T[] => (d.etat === 'pret' ? d.valeur : VIDE)

/** Les éléments rangés par jour, dans l'ordre où ils arrivent. */
export function parDate<T extends { date: string }>(elements: readonly T[]): Map<string, T[]> {
  const jours = new Map<string, T[]>()
  for (const e of elements) {
    const deja = jours.get(e.date)
    if (deja) deja.push(e)
    else jours.set(e.date, [e])
  }
  return jours
}

/** Ce qui se compte dans le mois affiché, sans les jours des mois voisins. */
export function compterLeMois(
  mois: number,
  seances: readonly SeanceLue[],
  planning: readonly SeancePrevue[],
): Record<'faite' | NonNullable<SeancePrevue['statut']>, number> {
  const compte = { faite: 0, prevue: 0, a_rattraper: 0, abandonnee: 0 }
  const duMois = (iso: string) => Number(iso.slice(5, 7)) === mois + 1
  for (const s of seances) if (duMois(s.date)) compte.faite++
  for (const p of planning) if (duMois(p.date)) compte[p.statut ?? 'prevue']++
  return compte
}

interface MoisEnReserve {
  quand: number
  seances: Promise<SeanceLue[]>
  planning: Promise<SeancePrevue[]>
}

/** Au-delà, un mois lu d'avance est redemandé. */
const FRAICHEUR = 3 * 60_000

const lireSeances = async (debut: string, fin: string): Promise<SeanceLue[]> =>
  exiger(await api.GET('/api/streetlifting/seances', { params: { query: { debut, fin } } }), messageErreur)
const lirePlanning = async (debut: string, fin: string): Promise<SeancePrevue[]> =>
  exiger(await api.GET('/api/streetlifting/planning', { params: { query: { debut, fin } } }), messageErreur)

const auMois = (d: Date): Omit<MoisAffiche, 'sens' | 'tour'> => ({
  annee: d.getFullYear(),
  mois: d.getMonth(),
})

/**
 * Tout ce que le calendrier sait et sait faire, sans rien montrer : le mois, le filtre, les séances, les
 * périodes, ce qui est ouvert, et les changements avec de quoi revenir en arrière. Chaque thème le dessine.
 */
export function useCalendrier({
  depart,
  voisins = false,
}: {
  /** Un jour du mois à ouvrir ; sans lui, le mois en cours. */
  depart?: string | undefined
  /** Lire d'avance le mois d'avant et celui d'après. */
  voisins?: boolean
} = {}) {
  const [vu, setMois] = useState<MoisAffiche>(() => ({
    ...auMois(depart ? depuisIso(depart) : new Date()),
    sens: 0,
    tour: 0,
  }))
  const { annee, mois } = vu
  const [filtre, setFiltre] = useState<number | null>(null)
  const [ouverte, setOuverte] = useState<SeanceLue | null>(null)
  const [prevueOuverte, setPrevueOuverte] = useState<{
    prevue: SeancePrevue
    proposition?: Proposition
  } | null>(null)
  const [annonce, setAnnonce] = useState<{ phrase: string; seance: Reperee | null } | null>(null)
  const [periodeOuverte, setPeriodeOuverte] = useState<Brouillon | null>(null)
  const coloriage = useColoriage(setPeriodeOuverte)

  const grille = useMemo(() => grilleDuMois(annee, mois), [annee, mois])
  const debut = grille[0]?.[0] ?? ''
  const fin = grille.at(-1)?.at(-1) ?? ''

  /* Les mois voisins, lus d'avance : tourner la page ne fait plus attendre. */
  const reserve = useRef(new Map<string, MoisEnReserve>())
  const prendreEnReserve = (mois: string) => {
    const m = reserve.current.get(mois)
    return m && Date.now() - m.quand < FRAICHEUR ? m : undefined
  }

  const [seances] = useDonnees(
    async () => ({
      pour: debut,
      liste: await (prendreEnReserve(debut)?.seances ?? lireSeances(debut, fin)),
    }),
    [debut, fin],
  )
  const [planning, rechargerPlanning] = useDonnees(
    async () => ({
      pour: debut,
      liste: await (prendreEnReserve(debut)?.planning ?? lirePlanning(debut, fin)),
    }),
    [debut, fin],
  )
  const [blocs] = useDonnees<PeriodeBloc[]>(
    async () => exiger(await api.GET('/api/streetlifting/blocs'), messageErreur),
    [],
  )
  const [exercices] = useDonnees<Exercice[]>(
    async () => exiger(await api.GET('/api/streetlifting/exercices'), messageErreur),
    [],
  )
  const [periodes, rechargerPeriodes] = useDonnees<PeriodeColoree[]>(
    async () => exiger(await api.GET('/api/streetlifting/periodes'), messageErreur),
    [],
  )
  const [retards, rechargerRetards] = useDonnees<SeanceEnRetard[]>(
    async () => exiger(await api.GET('/api/streetlifting/a-rattraper'), messageErreur),
    [],
  )

  const aJour =
    periodes.etat !== 'chargement' &&
    seances.etat === 'pret' &&
    planning.etat === 'pret' &&
    seances.valeur.pour === debut &&
    planning.valeur.pour === debut
  useEffect(() => {
    if (!voisins || !aJour) return
    // Le mois affiché n'est plus d'avance : la prochaine fois, il sera relu.
    reserve.current.delete(debut)
    const lire = window.setTimeout(() => {
      for (const delta of [1, -1]) {
        const d = new Date(annee, mois + delta, 1)
        const g = grilleDuMois(d.getFullYear(), d.getMonth())
        const [de, a] = [g[0]![0]!, g.at(-1)!.at(-1)!]
        if (prendreEnReserve(de)) continue
        const m = { quand: Date.now(), seances: lireSeances(de, a), planning: lirePlanning(de, a) }
        reserve.current.set(de, m)
        // Ratée, elle ne compte pas : le mois sera demandé en son temps.
        Promise.all([m.seances, m.planning]).catch(() => reserve.current.delete(de))
      }
    }, 200)
    return () => window.clearTimeout(lire)
  }, [voisins, aJour, debut, annee, mois])

  const lues = seances.etat === 'pret' ? seances.valeur.liste : VIDE
  const prevues = planning.etat === 'pret' ? planning.valeur.liste : VIDE
  const faitesVues = useMemo(
    () => lues.filter((s) => filtre === null || s.series.some((x) => x.exercice_id === filtre)),
    [lues, filtre],
  )
  const prevuesVues = useMemo(
    () => prevues.filter((p) => filtre === null || p.exercices.some((x) => x.exercice_id === filtre)),
    [prevues, filtre],
  )

  /** Après un changement : tout relire, et le dire avec de quoi revenir en arrière. */
  const change = (phrase: string, seance: Reperee | null) => {
    setPrevueOuverte(null)
    setAnnonce({ phrase, seance })
    reserve.current.clear()
    rechargerPlanning()
    rechargerRetards()
  }

  /** Mettre une séance à un autre jour. S'il y a de quoi prévenir, rien n'est fait et la séance s'ouvre. */
  async function poser(prevue: SeancePrevue, au: string): Promise<boolean> {
    if (au === prevue.date) return false
    const issue = await changerSeance(prevue, { action: 'deplacer', au })
    if (issue.fait) change(`« ${prevue.titre} » est décalée au ${dateCourte(au)}`, prevue)
    else setPrevueOuverte({ prevue, proposition: { au, ...issue } })
    return issue.fait
  }

  async function annuler(seance: Reperee) {
    const issue = await changerSeance(seance, { action: 'annuler' })
    change(issue.fait ? `« ${seance.titre} » reprend sa place d’avant` : (issue.erreur ?? ''), null)
  }

  /** `sens` et `tour` disent au thème de quel côté faire entrer le mois, et de recommencer à chaque fois. */
  const avancer = (choisir: (vu: Date) => Date) =>
    setMois((avant) => {
      const d = choisir(new Date(avant.annee, avant.mois, 1))
      const ecart = (d.getFullYear() - avant.annee) * 12 + d.getMonth() - avant.mois
      return ecart === 0 ? avant : { ...auMois(d), sens: Math.sign(ecart), tour: avant.tour + 1 }
    })

  return {
    vu,
    grille,
    debut,
    fin,
    jour: aujourdhui(),
    deplacer: (delta: number) => avancer((d) => new Date(d.getFullYear(), d.getMonth() + delta, 1)),
    allerA: (iso: string) => avancer(() => depuisIso(iso)),
    revenirAujourdhui: () => avancer(() => new Date()),

    filtre,
    setFiltre,
    exercices: liste(exercices),
    blocs: liste(blocs),
    periodes: liste(periodes),
    retards: liste(retards),
    seances: faitesVues,
    planning: prevuesVues,
    /** Vrai quand tout ce qui s'écrit sur le mois est lu, et que c'est bien ce mois-là. */
    aJour,
    erreurs: [seances, planning, periodes].flatMap((d) => (d.etat === 'erreur' ? [d.message] : [])),

    ouverte,
    setOuverte,
    prevueOuverte,
    setPrevueOuverte,
    periodeOuverte,
    setPeriodeOuverte,
    coloriage,

    annonce,
    setAnnonce,
    change,
    poser,
    annuler,
    /** Une période vient d'être enregistrée ou effacée. */
    periodeChangee: (phrase: string) => {
      setPeriodeOuverte(null)
      setAnnonce({ phrase, seance: null })
      rechargerPeriodes()
    },
  }
}

export type Calendrier = ReturnType<typeof useCalendrier>
