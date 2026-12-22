import type { Module, Prise } from './formulaire'

export const LIBELLES_MODULES: Record<Module, { nom: string; aide: string }> = {
  force: { nom: 'Force', aide: 'Lourd, sur un exercice principal' },
  volume: { nom: 'Volume', aide: 'Plus léger, plus de séries ; isolation' },
  poids_de_corps: { nom: 'Poids de corps', aide: 'Tractions, pompes, dips, squats' },
  test: { nom: 'Test 1RM', aide: 'La tentative compte dans ton max, la montée en charge non' },
}

export const PRISES: readonly { valeur: Prise; nom: string; court: string }[] = [
  { valeur: 'pronation', nom: 'Pronation', court: 'P' },
  { valeur: 'supination', nom: 'Supination', court: 'S' },
  { valeur: 'neutre', nom: 'Neutre', court: 'N' },
]

/** La prise ne se choisit que sur les tractions (lestées ou au poids de corps). */
export const aUnePrise = (slug: string | undefined) => slug === 'traction' || slug === 'traction-pdc'

/** Les méthodes d'intensification, avec ce qu'il faut noter pour chacune. */
export const METHODES = [
  { valeur: 'cluster', nom: 'Cluster', aide: 'Reps = toutes les répétitions du cluster (3 × 1 → 3).' },
  { valeur: 'echelle', nom: 'Échelle', aide: 'Reps = total de l’échelle (1-2-3 → 6).' },
  { valeur: 'degressive', nom: 'Dégressive', aide: 'Reps = total ; charge = la plus lourde.' },
  { valeur: 'rest_pause', nom: 'Rest-pause', aide: 'Reps = total, mini-séries comprises.' },
  { valeur: 'myo_reps', nom: 'Myo-reps', aide: 'Reps = total, activation comprise.' },
  { valeur: 'pause', nom: 'Pause', aide: 'Arrêt marqué à chaque répétition.' },
  { valeur: 'tempo', nom: 'Tempo', aide: 'Montée ou descente ralentie.' },
  { valeur: 'negative', nom: 'Négatives', aide: 'Descentes seules, freinées.' },
] as const
