import { api } from '../../api/client'
import type { SuiviTechnique } from '../../api/types'
import { useDonnees } from '../../commun/useDonnees'

/** Les maintiens et le menton d'un exercice ; `null` tant qu'il n'y a rien à en dire. */
export function useTechnique(exerciceId: number | null): SuiviTechnique | null {
  const [lu] = useDonnees(
    async () =>
      exerciceId === null
        ? null
        : // S'il ne se lit pas, l'analyse reste entière sans lui.
          ((
            await api.GET('/api/streetlifting/technique/{exercice_id}', {
              params: { path: { exercice_id: exerciceId } },
            })
          ).data ?? null),
    [exerciceId],
  )
  const suivi = lu.etat === 'pret' ? lu.valeur : null
  return suivi?.maintiens?.length || suivi?.mentons?.length ? suivi : null
}
