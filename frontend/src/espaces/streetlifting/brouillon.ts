/** La séance commencée, gardée sur cette machine : on peut aller voir ailleurs et revenir la finir. */
import { type Formulaire, reserverCles } from './formulaire'
import type { ArriveeSaisie } from './useSaisie'

/** La séance, et ce que Le large sait en plus : ce qui n'est que proposé. Papier n'en a pas besoin. */
export interface Brouillon {
  formulaire: Formulaire
  traces: ReadonlySet<string>
  vises: Readonly<Record<string, string>>
}

const MEMOIRE = 'oh-hisse.saisie-commencee.v1'

/** Ce que l'arrivée propose : une autre séance prévue ne reprend pas le brouillon de celle-ci. */
type Attendue = Pick<Formulaire, 'bloc_id' | 'rang_modele'> | null

export const attendueDe = (arrivee: ArriveeSaisie): Attendue => {
  const { prevue, seanceDuJour: jour } = arrivee ?? {}
  if (prevue) return { bloc_id: prevue.bloc_id, rang_modele: prevue.rang_modele }
  return jour ? { bloc_id: jour.bloc?.id ?? null, rang_modele: jour.bloc?.rang_modele ?? null } : null
}

export function garder({ formulaire, traces, vises }: Brouillon): void {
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

export function relire(attendue: Attendue): Brouillon | null {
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

const CORRECTION = 'oh-hisse.correction-commencee.v1'

/** Ce que dit une séance, sans les clés que chaque ouverture redonne à ses lignes. */
const empreinte = (f: Formulaire): string =>
  JSON.stringify(f, (cle, v: unknown) => (cle === 'cle' ? undefined : v))

export const estCorrigee = (f: Formulaire, origine: Formulaire): boolean =>
  empreinte(f) !== empreinte(origine)

/** Les changements d'une séance déjà enregistrée, avec ce qu'elle disait quand on les a commencés. */
export function garderCorrection(
  id: string,
  origine: Formulaire,
  { formulaire, traces, vises }: Brouillon,
): void {
  try {
    const garde = { id, origine: empreinte(origine), formulaire, traces: [...traces], vises }
    localStorage.setItem(CORRECTION, JSON.stringify(garde))
  } catch {
    // Stockage refusé : la correction vit le temps de la page.
  }
}

/** Oublie la correction de cette séance ; celle d'une autre reste. */
export function oublierCorrection(id: string): void {
  try {
    if (lireCorrection()?.id === id) localStorage.removeItem(CORRECTION)
  } catch {
    // Rien n'était gardé.
  }
}

/** La correction commencée, si la séance n'a pas changé depuis. */
export function relireCorrection(id: string, origine: Formulaire): Brouillon | null {
  try {
    const garde = lireCorrection()
    if (garde?.id !== id || garde.origine !== empreinte(origine)) return null
    const f = garde.formulaire
    if (!Array.isArray(f?.groupes) || !Array.isArray(f.renfo) || !Array.isArray(garde.traces)) return null
    reserverCles(f)
    return { formulaire: f, traces: new Set(garde.traces), vises: garde.vises ?? {} }
  } catch {
    return null
  }
}

const lireCorrection = () =>
  JSON.parse(localStorage.getItem(CORRECTION) ?? 'null') as {
    id: string
    origine: string
    formulaire: Formulaire
    traces: string[]
    vises: Record<string, string>
  } | null
