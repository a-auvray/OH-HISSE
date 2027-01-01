import FRAGMENT from './monde.frag?raw'

/*
 * Le dessin du monde en plusieurs versions. La carte graphique met deux secondes à préparer le dessin complet la toute
 * première fois ; une version qui ne contient que le lieu où l'on arrive est prête en un tiers de ce temps. Le peintre
 * les prépare ensemble, montre la première prête, et passe à la suivante en fondu.
 */

export type Genre = 'calme' | 'tempete'
/** Ce qu'un dessin peut contenir (voir l'en-tête de monde.frag). */
export type Morceau = 'BOUEE' | 'GREEMENT' | 'PRES' | 'HAUT' | 'FOND' | 'SEUL_FOND' | 'LUNE' | 'DETAILS'

const TOUT: readonly Morceau[] = ['BOUEE', 'GREEMENT', 'PRES', 'HAUT', 'FOND', 'LUNE', 'DETAILS']
/** Ce qu'il faut voir d'abord dans chaque lieu, puis ce qui s'y ajoute. */
const ARRIVEES: Readonly<Record<string, readonly (readonly Morceau[])[]>> = {
  accueil: [[], ['GREEMENT', 'BOUEE']],
  marine: [['BOUEE']],
  'vie-courante': [['HAUT']],
  streetlifting: [['PRES']],
  objectifs: [['FOND', 'SEUL_FOND']],
}

/** Les versions à préparer pour arriver dans un lieu, de la plus rapide à la complète. */
export function paliers(lieu: string, nuit: boolean): (readonly Morceau[])[] {
  const arrivee = (ARRIVEES[lieu] ?? [[]]).map((m) =>
    nuit && !m.includes('SEUL_FOND') ? [...m, 'LUNE' as const] : m,
  )
  return [...arrivee, TOUT]
}

/** Le texte du dessin, avec ce qu'il doit contenir. `tempete` : tempete.frag, chargé au premier besoin. */
export function dessin(morceaux: readonly Morceau[], tempete: string | null): string {
  const drapeaux = [...morceaux, ...(tempete === null ? [] : ['TEMPETE'])].map((m) => `#define ${m}\n`)
  return FRAGMENT.replace('#version 300 es\n', `#version 300 es\n${drapeaux.join('')}`).replace(
    '//@TEMPETE\n',
    tempete === null ? '' : `${tempete}\n`,
  )
}

/** Le dessin de la tempête ne se télécharge que si on la choisit. */
export async function chargerDessin(genre: Genre): Promise<string | null> {
  return genre === 'calme' ? null : (await import('./tempete.frag?raw')).default
}
