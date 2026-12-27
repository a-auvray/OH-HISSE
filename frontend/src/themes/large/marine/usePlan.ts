import { api } from '../../../api/client'
import { messageErreur } from '../../../api/types'
import { exiger, useDonnees } from '../../../commun/useDonnees'

/**
 * Le meilleur créneau et le temps conseillé dans l'eau : la même question que `useCreneau` (nage de 40 min
 * sans combinaison), dont on garde aussi la durée. Null tant qu'on ne sait pas ; l'erreur ne bloque jamais la page.
 */
export function usePlan(spotId: number | null) {
  const [reponse] = useDonnees(async () => {
    if (spotId === null) return null
    const plan = exiger(
      await api.GET('/api/marine/assistant', {
        params: { query: { spot_id: spotId, mode: 'nage', duree_min: 40, combinaison: false } },
      }),
      (e) => messageErreur(e, 'Assistant indisponible.'),
    )
    return { creneau: plan.creneaux[0] ?? null, durees: plan.recommandations?.durees ?? null }
  }, [spotId])
  return reponse.etat === 'pret' ? reponse.valeur : null
}
