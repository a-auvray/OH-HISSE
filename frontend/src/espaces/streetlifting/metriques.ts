import type { Metrique, Nature, Periode } from './chronologie'

/**
 * Les grandeurs que l'analyse sait tracer, communes à tous les thèmes. Chacune répond à une question, et
 * `genre` dit ce qui s'y compare :
 * - `estimation` : toutes les séances, ramenées à la même mesure ; une seule courbe ;
 * - `comparable` : une seule nature de séance à la fois ;
 * - `cumul` : le total d'une semaine ou d'un mois, en barres. Une séance isolée n'y dit rien.
 */
export interface DefinitionMetrique {
  id: Metrique
  libelle: string
  unite: string
  question: string
  genre: 'estimation' | 'comparable' | 'cumul'
}

export const METRIQUES: DefinitionMetrique[] = [
  {
    id: 'e1rm_lest_kg',
    libelle: '1RM estimé',
    unite: 'kg de lest',
    question: 'Est-ce que je deviens plus fort ?',
    genre: 'estimation',
  },
  {
    id: 'charge_max_kg',
    libelle: 'Charge réelle',
    unite: 'kg de lest',
    question: 'Pour un même type de séance, est-ce que je mets plus lourd ?',
    genre: 'comparable',
  },
  {
    id: 'tonnage_kg',
    libelle: 'Tonnage',
    unite: 'kg',
    question: 'Combien de kilos ai-je soulevés en tout ?',
    genre: 'cumul',
  },
  {
    id: 'series',
    libelle: 'Séries',
    unite: 'séries',
    question: 'Combien de séries ai-je faites ?',
    genre: 'cumul',
  },
  {
    id: 'reps',
    libelle: 'Répétitions',
    unite: 'reps',
    question: 'Combien de répétitions ai-je faites ?',
    genre: 'cumul',
  },
  {
    id: 'rpe_moyen',
    libelle: 'RPE moyen',
    unite: 'RPE',
    question: 'Pour un même type de séance, est-ce que c’est plus dur ou plus facile ?',
    genre: 'comparable',
  },
]

export const NATURES: Record<Nature, string> = {
  force: 'Force',
  volume: 'Volume',
  cluster: 'Cluster',
  poids_de_corps: 'Poids du corps',
  test: 'Test 1RM',
  maintien: 'Maintien',
  partielle_haute: 'Demi-tractions hautes',
}

export const PERIODES: { id: Periode; libelle: string }[] = [
  { id: 'seance', libelle: 'Séance' },
  { id: 'semaine', libelle: 'Semaine' },
  { id: 'mois', libelle: 'Mois' },
]
