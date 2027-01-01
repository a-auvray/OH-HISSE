import type { IdEspace } from '../../espaces/espaces'

type Paquet = typeof import('./espaces')

let paquet: Paquet | null = null
let enRoute: Promise<Paquet> | null = null

/** Le code des quatre espaces, demandé une fois. Un échec (réseau coupé) se rejoue à la demande suivante. */
export function chargerEspaces(): Promise<Paquet> {
  enRoute ??= import('./espaces').then(
    (p) => (paquet = p),
    (e: unknown) => {
      enRoute = null
      throw e
    },
  )
  return enRoute
}

/** Le code, s'il est déjà là : la page se monte alors dans l'instant, sans passer par une attente. */
export const espacesPrets = (): Paquet | null => paquet

/** L'accueil est au repos : le code des espaces arrive avant qu'on parte. */
export function preparerLeCode(): () => void {
  const partir = () => void chargerEspaces().catch(() => undefined)
  // Sans requestIdleCallback (Safari), un petit délai fait l'affaire.
  const auRepos = globalThis.requestIdleCallback as typeof requestIdleCallback | undefined
  if (!auRepos) {
    const m = setTimeout(partir, 600)
    return () => clearTimeout(m)
  }
  const m = auRepos(partir, { timeout: 2500 })
  return () => cancelIdleCallback(m)
}

let vise: { espace: IdEspace; quand: number } | null = null

/** On s'apprête à partir pour un espace : son code, puis ses données. Une main qui tire le dit vingt fois. */
export function preparer(espace: IdEspace): void {
  if (vise?.espace === espace && Date.now() - vise.quand < 2000) return
  vise = { espace, quand: Date.now() }
  void chargerEspaces()
    .then((p) => p.lireDAvance(espace))
    .catch(() => undefined)
}
