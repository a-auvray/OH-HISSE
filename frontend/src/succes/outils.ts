import type { components } from '../api/schema'

export type Succes = components['schemas']['SuccesLu']

export const RARETES: Record<Succes['rarete'], string> = {
  commun: 'Commun',
  rare: 'Rare',
  epique: 'Épique',
  mythique: 'Mythique',
}

/** Les obtenus d'abord (les plus récents en tête), puis les plus proches du but, puis les mystères. */
export function trier(succes: readonly Succes[]): Succes[] {
  const avancement = (s: Succes) => (s.seuil ? Math.min((s.valeur ?? 0) / s.seuil, 1) : -1)
  return [...succes].sort((a, b) => {
    if (a.obtenu_le || b.obtenu_le) return (b.obtenu_le ?? '').localeCompare(a.obtenu_le ?? '')
    return avancement(b) - avancement(a)
  })
}
