import type { Module, Prise } from './formulaire'

export const LIBELLES_MODULES: Record<Module, { nom: string; aide: string }> = {
  force: { nom: 'Force', aide: 'Lourd, sur un exercice principal' },
  volume: { nom: 'Volume', aide: 'Plus léger, plus de séries ; isolation' },
  poids_de_corps: { nom: 'Poids de corps', aide: 'Tractions, pompes, dips, squats' },
}

export const PRISES: readonly { valeur: Prise; nom: string }[] = [
  { valeur: 'pronation', nom: 'Pronation' },
  { valeur: 'supination', nom: 'Supination' },
  { valeur: 'neutre', nom: 'Neutre' },
]

/** La prise ne se choisit que sur les tractions (lestées ou au poids de corps). */
export const aUnePrise = (slug: string | undefined) => slug === 'traction' || slug === 'traction-pdc'
