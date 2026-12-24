import type { Cadrage } from './monde/monde'

export interface CadragePage extends Cadrage {
  /** La page occupe tout l'écran et se pose à même le monde (sans défilement ni voile). */
  plein?: boolean
}

/** Trois places le long de la coque : à l'étrave (on voit la mer à droite), au milieu, à la poupe. */
const ETRAVE = [0.33, -0.44] as const
const MILIEU = [1.75, -0.6] as const
const POUPE = [2.6, -0.52] as const

/**
 * Où regarde la caméra pour chaque page. Une page dense assourdit le monde (voile) pour qu'on la lise ;
 * une page dessinée pour le Large le laisse à nu.
 */
const CADRAGES: Readonly<Record<string, CadragePage>> = {
  '/streetlifting': { coque: MILIEU },
  '/streetlifting/seance-du-jour': { coque: ETRAVE },
  '/streetlifting/saisie': { coque: POUPE, voile: 0.35 },
  '/streetlifting/analyse': { coque: MILIEU, voile: 0.2 },
  '/vie-courante': { voile: 0.8 },
  '/marine': { voile: 0.8 },
  '/objectifs': { voile: 0.55 },
}

export function cadrageDe(chemin: string): CadragePage {
  const exact = CADRAGES[chemin.replace(/\/+$/, '')]
  if (exact) return exact
  // Une sous-page (saisie d'une séance précise) garde le cadrage de sa page ; les autres pages sont denses.
  const parent = chemin.split('/').slice(0, 3).join('/')
  return CADRAGES[parent] && chemin.split('/').length > 3 ? CADRAGES[parent] : { voile: 0.86 }
}
