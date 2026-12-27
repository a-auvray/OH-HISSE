import { useState } from 'react'

import { api } from '../../api/client'
import { messageErreur } from '../../api/types'
import { avecReprise } from '../../commun/reprise'
import { exiger, useDonnees } from '../../commun/useDonnees'

/**
 * Ce que l'espace Marine sait à tout moment : les plages, celle qui est
 * choisie (la première par défaut) et ses conditions. Commun à tous les thèmes.
 */
export function useMarine() {
  const [spots, relirePlages] = useDonnees(
    async () => exiger(await api.GET('/api/marine/spots'), (e) => messageErreur(e)),
    [],
  )
  const [choix, choisirSpot] = useState<number | null>(null)
  const spotId = choix ?? (spots.etat === 'pret' ? (spots.valeur[0]?.id ?? null) : null)

  const [conditions, recharger] = useDonnees(
    async () =>
      spotId === null
        ? null
        : exiger(
            // Au démarrage le réseau peut ne pas être prêt : on réessaie avant d'afficher une erreur.
            await avecReprise(() =>
              api.GET('/api/marine/conditions', { params: { query: { spot_id: spotId } } }),
            ),
            (e) => messageErreur(e, 'Conditions indisponibles.'),
          ),
    [spotId],
  )

  // Sans les plages, on ne demande rien à la mer : leur panne est celle de la page, « Réessayer » les relit.
  const panne = spots.etat === 'erreur'
  return {
    spots,
    spotId,
    choisirSpot,
    conditions: panne ? spots : conditions,
    recharger: panne ? relirePlages : recharger,
  }
}
