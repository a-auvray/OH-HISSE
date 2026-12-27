import { type FormEvent, useState } from 'react'

import type { ContenuVoulu, Exercice, SeancePrevue } from '../../api/types'
import { dateCourte } from '../../commun/format'
import { changerSeance } from './changements'

export interface LigneEcrite {
  cle: number
  exercice_id: number
  series: string
  reps: string
  /** Vide : sans charge écrite. */
  charge: string
  rpe_cible: number | null
  methode: SeancePrevue['exercices'][number]['methode']
}

export interface RenfoEcrit {
  cle: number
  exercice_id: number
  series: string
}

const entier = (texte: string, max: number): number | null => {
  const n = Number(texte)
  return Number.isInteger(n) && n >= 1 && n <= max ? n : null
}
/** « 32,5 » ou « 32.5 » ; rien d'écrit n'est pas zéro. */
const kilos = (texte: string): number | null | undefined => {
  if (!texte.trim()) return null
  const n = Number(texte.replace(',', '.'))
  return Number.isFinite(n) && n >= 0 && n <= 600 ? n : undefined
}

let suivante = 0
const cle = () => ++suivante

/** Changer les exercices d'une séance prévue, pour ce jour-là seulement : le programme garde les siens. */
export function useContenu({
  prevue,
  exercices,
  fait,
}: {
  prevue: SeancePrevue
  exercices: readonly Exercice[]
  fait: (phrase: string) => void
}) {
  const [lignes, setLignes] = useState<LigneEcrite[]>(() =>
    prevue.exercices.map((e) => ({
      cle: cle(),
      exercice_id: e.exercice_id,
      series: String(e.series),
      reps: String(e.reps),
      charge: e.charge_kg == null ? '' : String(e.charge_kg).replace('.', ','),
      rpe_cible: e.rpe_cible,
      methode: e.methode ?? null,
    })),
  )
  const [renfo, setRenfo] = useState<RenfoEcrit[]>(() =>
    (prevue.renfo ?? []).map((r) => ({
      cle: cle(),
      exercice_id: r.exercice_id,
      series: String(r.series),
    })),
  )
  const [erreur, setErreur] = useState<string | null>(null)
  const [enCours, setEnCours] = useState(false)
  const [depart] = useState(() => JSON.stringify([lignes, renfo]))

  const mouvements = exercices.filter((e) => e.categorie !== 'renfo')
  const deRenfo = exercices.filter((e) => e.categorie === 'renfo')

  function contenu(): ContenuVoulu | string {
    if (lignes.length + renfo.length === 0) return 'Garde au moins un exercice, ou supprime la séance.'
    const ecrites = []
    for (const l of lignes) {
      const [series, reps, charge] = [entier(l.series, 20), entier(l.reps, 100), kilos(l.charge)]
      const nom = exercices.find((e) => e.id === l.exercice_id)?.nom ?? 'Cet exercice'
      if (series === null) return `${nom} : de 1 à 20 séries.`
      if (reps === null) return `${nom} : de 1 à 100 répétitions.`
      if (charge === undefined) return `${nom} : une charge de 0 à 600 kg.`
      ecrites.push({
        exercice_id: l.exercice_id,
        series,
        reps,
        charge_kg: charge,
        rpe_cible: l.rpe_cible,
        methode: l.methode ?? null,
      })
    }
    const renforts = []
    for (const r of renfo) {
      const series = entier(r.series, 20)
      if (series === null) return 'Renfo : de 1 à 20 séries.'
      renforts.push({ exercice_id: r.exercice_id, series })
    }
    return { exercices: ecrites, renfo: renforts }
  }

  async function enregistrer(e: FormEvent) {
    e.preventDefault()
    const voulu = contenu()
    if (typeof voulu === 'string') return setErreur(voulu)
    setEnCours(true)
    setErreur(null)
    const issue = await changerSeance(prevue, { action: 'modifier', confirme: true, contenu: voulu })
    setEnCours(false)
    if (issue.fait) fait(`« ${prevue.titre} » du ${dateCourte(prevue.date)} est modifiée`)
    else setErreur(issue.erreur ?? null)
  }

  return {
    lignes,
    renfo,
    mouvements,
    deRenfo,
    erreur,
    enCours,
    inchange: JSON.stringify([lignes, renfo]) === depart,
    ecrire: (cible: number, quoi: Partial<LigneEcrite>) =>
      setLignes((toutes) => toutes.map((l) => (l.cle === cible ? { ...l, ...quoi } : l))),
    ecrireRenfo: (cible: number, quoi: Partial<RenfoEcrit>) =>
      setRenfo((tous) => tous.map((r) => (r.cle === cible ? { ...r, ...quoi } : r))),
    enlever: (cible: number) => {
      setLignes((toutes) => toutes.filter((l) => l.cle !== cible))
      setRenfo((tous) => tous.filter((r) => r.cle !== cible))
    },
    ajouter: () =>
      setLignes((toutes) => [
        ...toutes,
        {
          cle: cle(),
          exercice_id: mouvements[0]?.id ?? 0,
          series: '3',
          reps: '5',
          charge: '',
          rpe_cible: null,
          methode: null,
        },
      ]),
    ajouterRenfo: () =>
      setRenfo((tous) => [...tous, { cle: cle(), exercice_id: deRenfo[0]?.id ?? 0, series: '3' }]),
    enregistrer,
  }
}
