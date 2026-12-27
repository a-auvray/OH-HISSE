/*
 * Deux gestes ne se devinent pas : la molette et le paysage qu'on tire. L'accueil les souffle les
 * premières fois ; chacun disparaît dès qu'on s'en est servi, et pour de bon après quelques visites.
 */
export type Geste = 'molette' | 'tirer' | 'rentrer'

const CLE = 'oh-hisse.large.indices'
const VISITES_MAX = 4

interface Memoire {
  vus: Geste[]
  visites: number
}

function lire(): Memoire {
  try {
    const m = JSON.parse(localStorage.getItem(CLE) ?? '') as Partial<Memoire>
    return { vus: Array.isArray(m.vus) ? m.vus : [], visites: Number(m.visites) || 0 }
  } catch {
    return { vus: [], visites: 0 }
  }
}

function ecrire(m: Memoire): void {
  try {
    localStorage.setItem(CLE, JSON.stringify(m))
  } catch {
    // Stockage refusé : l'indice reviendra, rien de grave.
  }
}

/** Les gestes encore à souffler. */
export function gestesASouffler(): Geste[] {
  const { vus, visites } = lire()
  if (visites >= VISITES_MAX) return []
  return (['molette', 'tirer'] as const).filter((g) => !vus.includes(g))
}

/** Le geste du retour se souffle une seule fois, sur la première page qu'on ouvre. */
export const retourASouffler = (): boolean => !lire().vus.includes('rentrer')

/** Une visite de plus pendant laquelle on les a montrés. */
export function noterVisite(): void {
  const m = lire()
  ecrire({ ...m, visites: m.visites + 1 })
}

export function noterGeste(geste: Geste): void {
  const m = lire()
  if (!m.vus.includes(geste)) ecrire({ ...m, vus: [...m.vus, geste] })
}
