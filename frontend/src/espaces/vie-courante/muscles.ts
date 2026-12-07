import type { EtatDuJour } from '../../api/types'

type Muscle = NonNullable<EtatDuJour['recuperation']['muscles']>[number]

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
      heures: Math.max(1, Math.round(m.restant_h)),
      niveau: m.restant_h > 48 ? 'repos' : m.restant_h > 24 ? 'alleger' : 'bientot',
      part: Math.min(1, m.restant_h / 72),
    }))
}
