/** La séance commencée, gardée sur cette machine : on peut aller voir ailleurs et revenir la finir. */
import { type Formulaire, reserverCles } from '../../../../espaces/streetlifting/formulaire'
import type { Etat } from './ecriture'

const MEMOIRE = 'oh-hisse.saisie-commencee.v1'

/** Ce que l'arrivée propose : une autre séance prévue ne reprend pas le brouillon de celle-ci. */
type Attendue = Pick<Formulaire, 'bloc_id' | 'rang_modele'> | null

export function garder({ formulaire, traces, vises }: Etat): void {
  try {
    localStorage.setItem(MEMOIRE, JSON.stringify({ formulaire, traces: [...traces], vises }))
  } catch {
    // Stockage refusé : la séance vit le temps de la page.
  }
}

export function oublier(): void {
  try {
    localStorage.removeItem(MEMOIRE)
  } catch {
    // Rien n'était gardé.
  }
}

export function relire(attendue: Attendue): Etat | null {
  try {
    const garde = JSON.parse(localStorage.getItem(MEMOIRE) ?? 'null') as {
      formulaire: Formulaire
      traces: string[]
      vises: Record<string, string>
    } | null
    const f = garde?.formulaire
    if (!garde || !Array.isArray(f?.groupes) || !Array.isArray(f.renfo) || !Array.isArray(garde.traces))
      return null
    if (attendue && (f.bloc_id !== attendue.bloc_id || f.rang_modele !== attendue.rang_modele)) return null
    reserverCles(f)
    return { formulaire: f, traces: new Set(garde.traces), vises: garde.vises ?? {} }
  } catch {
    return null
  }
}
