import type { IdEspace } from '../../espaces/espaces'
import type { Cadrage } from './monde/monde'

export interface CadragePage extends Cadrage {
  /** La page occupe tout l'écran et se pose à même le monde (sans défilement ni voile). */
  plein?: boolean
  /** Une page hors des espaces : le lieu où elle mouille. On en revient par le même geste que de ce lieu. */
  mouillage?: IdEspace
}

/** Deux places le long de la coque : à l'étrave (on voit la mer à droite) et au milieu. */
const ETRAVE = [0.33, -0.44] as const
const MILIEU = [1.75, -0.503] as const
/** Haut sur la coque : de l'acier partout, sans la ligne de flottaison. */
const FLANC = [2.6, -0.68] as const

/** Fractions de la fenêtre, rayon en hauteurs, éclat : sous un texte qui défile, la lune reste sous ce qu'il supporte. */
const LUNE_SOMMEIL = [0.71, 0.355, 0.072, 0.34] as const
const LUNE_BRIEFINGS = [0.68, 0.2, 0.052, 0.17] as const

/**
 * Où regarde la caméra pour chaque page. Une page dense assourdit le monde (voile) pour qu'on la lise ;
 * une page dessinée pour le Large le laisse à nu.
 */
const CADRAGES: Readonly<Record<string, CadragePage>> = {
  // Le calendrier écrit son pied de page dans le rouge de la carène : la ligne blanche passe juste au-dessus.
  '/streetlifting': { coque: [1.75, -0.509] },
  '/streetlifting/seance-du-jour': { coque: ETRAVE, plein: true },
  // Comme le calendrier : la séance s’écrit sur l’acier, et se valide dans le rouge.
  '/streetlifting/saisie': { coque: [1.75, -0.509], plein: true },
  // Comme le calendrier, l’analyse écrit dans le rouge : le rail des grandeurs.
  '/streetlifting/analyse': { coque: MILIEU, plein: true },
  '/vie-courante': { plein: true },
  // Les pages du soir : sous le voile, la nuit et sa lune, là où la page n'écrit rien.
  '/vie-courante/sommeil': { plein: true, voile: 0.84, lune: LUNE_SOMMEIL },
  '/vie-courante/briefings': { voile: 0.84, lune: LUNE_BRIEFINGS },
  '/marine': { plein: true },
  '/marine/assistant': { voile: 0.68 },
  '/marine/carte': { voile: 0.3 },
  '/marine/carnet': { voile: 0.6 },
  '/objectifs': { plein: true },
  '/objectifs/blocs': { voile: 0.86 },
  '/objectifs/max': { voile: 0.72 },
  // Ton nom et tes médailles sont au flanc du navire ; les rappels, dans les nuages, avec le poids et le sommeil.
  '/compte': { mouillage: 'streetlifting', voile: 0.3, coque: FLANC },
  '/succes': { mouillage: 'streetlifting', voile: 0.3, coque: FLANC },
  '/classements': { mouillage: 'objectifs', voile: 0.86 },
  '/rappels': { mouillage: 'vie-courante', voile: 0.8 },
}

export function cadrageDe(chemin: string): CadragePage {
  const exact = CADRAGES[chemin.replace(/\/+$/, '')]
  if (exact) return exact
  // Une sous-page (saisie d'une séance précise) garde le cadrage de sa page ; les autres pages sont denses.
  const parent = chemin.split('/').slice(0, 3).join('/')
  return CADRAGES[parent] && chemin.split('/').length > 3 ? CADRAGES[parent] : { voile: 0.86 }
}
