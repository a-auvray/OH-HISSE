import type { Cadrage } from './monde/monde'

export interface CadragePage extends Cadrage {
  /** La page occupe tout l'écran et se pose à même le monde (sans défilement ni voile). */
  plein?: boolean
}

/** Trois places le long de la coque : à l'étrave (on voit la mer à droite), au milieu, à la poupe. */
const ETRAVE = [0.33, -0.44] as const
const MILIEU = [1.75, -0.503] as const
const POUPE = [2.6, -0.68] as const

/**
 * Où regarde la caméra pour chaque page. Une page dense assourdit le monde (voile) pour qu'on la lise ;
 * une page dessinée pour le Large le laisse à nu.
 */
const CADRAGES: Readonly<Record<string, CadragePage>> = {
  // Le calendrier écrit son pied de page dans le rouge de la carène : la ligne blanche passe juste au-dessus.
  '/streetlifting': { coque: [1.75, -0.509] },
  '/streetlifting/seance-du-jour': { coque: ETRAVE, plein: true },
  // La saisie défile : la caméra remonte, on n’a que de l’acier derrière les chiffres.
  '/streetlifting/saisie': { coque: POUPE, voile: 0.16 },
  // Comme le calendrier, l’analyse écrit dans le rouge : le rail des grandeurs.
  '/streetlifting/analyse': { coque: MILIEU, plein: true },
  // Le ciel à nu : l’anneau peint autour de l’astre est la récupération.
  '/vie-courante': { plein: true },
  '/vie-courante/sommeil': { plein: true, voile: 0.84 },
  '/vie-courante/briefings': { voile: 0.84 },
  '/marine': { plein: true },
  '/marine/assistant': { voile: 0.68 },
  '/marine/carte': { voile: 0.3 },
  '/marine/carnet': { voile: 0.6 },
  '/objectifs': { plein: true },
  '/objectifs/blocs': { voile: 0.86 },
  '/objectifs/max': { voile: 0.72 },
}

export function cadrageDe(chemin: string): CadragePage {
  const exact = CADRAGES[chemin.replace(/\/+$/, '')]
  if (exact) return exact
  // Une sous-page (saisie d'une séance précise) garde le cadrage de sa page ; les autres pages sont denses.
  const parent = chemin.split('/').slice(0, 3).join('/')
  return CADRAGES[parent] && chemin.split('/').length > 3 ? CADRAGES[parent] : { voile: 0.86 }
}
