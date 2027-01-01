import type { components } from '../api/schema'

export type Succes = components['schemas']['SuccesLu']

export const RARETES: Record<Succes['rarete'], string> = {
  commun: 'Commun',
  rare: 'Rare',
  epique: 'Épique',
  mythique: 'Mythique',
}

/** Ce qui est déjà fait, de 0 à 1 ; -1 quand rien ne se mesure. */
export const avancement = (s: Succes) => (s.seuil ? Math.min((s.valeur ?? 0) / s.seuil, 1) : -1)

/** Les obtenus d'abord (les plus récents en tête), puis les plus proches du but, puis les mystères. */
export function trier(succes: readonly Succes[]): Succes[] {
  return [...succes].sort((a, b) => {
    if (a.obtenu_le || b.obtenu_le) return (b.obtenu_le ?? '').localeCompare(a.obtenu_le ?? '')
    return avancement(b) - avancement(a)
  })
}

/** Une rangée au plus, sur un écran d'ordinateur. */
const PRESQUE_MAX = 6

/**
 * Trois rangs de médailles : bientôt à toi (la moitié du chemin est faite), obtenues, à gagner. D'une même
 * échelle (75, 80, 85 kg…) seule la prochaine marche est « bientôt » : les suivantes attendent leur tour.
 */
export function ranger(succes: readonly Succes[]) {
  const tries = trier(succes)
  const obtenus = tries.filter((s) => s.obtenu_le !== null)
  const reste = tries.filter((s) => s.obtenu_le === null)
  const echelles = new Set<string>()
  const presque = reste
    .filter((s) => {
      const echelle = `${s.categorie} ${s.valeur}`
      if (avancement(s) < 0.5 || echelles.has(echelle)) return false
      echelles.add(echelle)
      return true
    })
    .slice(0, PRESQUE_MAX)
  return { presque, obtenus, autres: reste.filter((s) => !presque.includes(s)) }
}
