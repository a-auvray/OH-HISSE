import { heuresRestantes } from '../../commun/format'
import type { EtatDuJour } from '../../api/types'

type Recuperation = EtatDuJour['recuperation']
type Muscle = NonNullable<Recuperation['muscles']>[number]

/** Les seuils de la consigne de séance : au-delà de 24 h on allège, au-delà de 48 h pas de max. */
export type Niveau = 'bientot' | 'alleger' | 'repos'

export interface MuscleEnCours {
  code: string
  nom: string
  heures: number
  niveau: Niveau
  part: number // 0 à 1, pour la barre (72 h et plus : pleine)
}

/** Les muscles pas encore récupérés, du plus long au plus court. */
export function musclesEnCours(muscles: Muscle[] | undefined): MuscleEnCours[] {
  return (muscles ?? [])
    .filter((m) => m.restant_h > 0)
    .sort((a, b) => b.restant_h - a.restant_h)
    .map((m) => ({
      code: m.code,
      nom: m.nom,
      heures: heuresRestantes(m.restant_h),
      niveau: m.restant_h > 48 ? 'repos' : m.restant_h > 24 ? 'alleger' : 'bientot',
      part: Math.min(1, m.restant_h / 72),
    }))
}

export interface BilanMuscles {
  /** Les muscles à montrer d'abord. */
  premiers: MuscleEnCours[]
  /** Les suivants, derrière « et n autres ». */
  suivants: MuscleEnCours[]
  /** Le gros muscle dont vient le temps de récupération affiché, s'il vient d'un muscle. */
  decisif: MuscleEnCours | null
  prets: number
}

/**
 * De quoi expliquer le chiffre de récupération : les muscles encore fatigués, celui qui fixe le délai
 * (le gros muscle le plus long, comme dans le moteur) et le nombre de muscles prêts. Null sans détail.
 */
export function bilanMuscles({ muscles, restant_h }: Recuperation, visibles = 3): BilanMuscles | null {
  if (!muscles?.length) return null
  const enCours = musclesEnCours(muscles)
  const gros = muscles.filter((m) => m.gros && m.restant_h > 0).sort((a, b) => b.restant_h - a.restant_h)[0]
  // Une ancienne règle générale (exercice sans muscles connus) peut fixer un délai plus long : alors aucun.
  const code = gros && gros.restant_h >= restant_h ? gros.code : null
  const decisif = enCours.find((m) => m.code === code) ?? null

  const premiers = enCours.slice(0, visibles)
  if (decisif && !premiers.includes(decisif)) premiers[premiers.length - 1] = decisif
  return {
    premiers,
    suivants: enCours.filter((m) => !premiers.includes(m)),
    decisif,
    prets: muscles.length - enCours.length,
  }
}

/** Comment lire la liste : ce que dit le gras, et ce qu'un délai change à la séance. Vide s'il n'y a rien à dire. */
export function regleMuscles({ premiers, suivants, decisif }: BilanMuscles): string {
  const seuils = [...premiers, ...suivants].some((m) => m.niveau !== 'bientot')
  return [
    ...(decisif ? ['En gras, le muscle qui fixe le délai.'] : []),
    ...(seuils ? ['Plus de 24 h : séance allégée. Plus de 48 h : pas de max.'] : []),
  ].join(' ')
}

const QUAND = new Intl.DateTimeFormat('fr-FR', {
  weekday: 'long',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Europe/Paris',
})

/** Quand reprendre fort : « mardi 18 h 18 », en un seul bloc. Sans date connue : « bientôt ». */
export const finDeRecuperation = (fin: string | null | undefined): string =>
  fin ? QUAND.format(new Date(fin)).replace(/\s*(\d{2}):(\d{2})/, ' $1\u00a0h\u00a0$2') : 'bientôt'
