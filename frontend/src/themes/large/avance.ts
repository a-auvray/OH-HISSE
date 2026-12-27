import { demanderDAvance } from '../../api/avance'
import { api } from '../../api/client'
import type { IdEspace } from '../../espaces/espaces'
import { grilleDuMois } from '../../espaces/streetlifting/chronologie'
import { monde } from './monde/monde'

/** La demande part, et sa réponse attend la page : ici, on n'en fait rien. */
const avance = {
  fetch: (requete: Request) => {
    demanderDAvance(requete)
    return Promise.resolve(new Response('null', { headers: { 'Content-Type': 'application/json' } }))
  },
}

/** Ce que la première page de chaque espace lit en s'ouvrant (les mêmes demandes, mot pour mot). */
const LECTURES: Record<IdEspace, () => void> = {
  streetlifting: () => {
    const d = new Date()
    const grille = grilleDuMois(d.getFullYear(), d.getMonth())
    const params = { query: { debut: grille[0]![0]!, fin: grille.at(-1)!.at(-1)! } }
    void api.GET('/api/streetlifting/seances', { params, ...avance })
    void api.GET('/api/streetlifting/planning', { params, ...avance })
    void api.GET('/api/streetlifting/blocs', avance)
    void api.GET('/api/streetlifting/exercices', avance)
    void api.GET('/api/streetlifting/periodes', avance)
    void api.GET('/api/streetlifting/a-rattraper', avance)
  },
  'vie-courante': () => {
    void api.GET('/api/vie-courante/etat', avance)
    void api.GET('/api/vie-courante/nuits', { params: { query: { jours: 7 } }, ...avance })
  },
  marine: () => {
    void api.GET('/api/marine/spots', avance)
    const plage = monde.conditions?.spot.id
    if (plage)
      void api.GET('/api/marine/conditions', { params: { query: { spot_id: plage } }, ...avance })
  },
  objectifs: () => {
    void api.GET('/api/objectifs', avance)
    void api.GET('/api/streetlifting/exercices', avance)
    void api.GET('/api/streetlifting/blocs', avance)
  },
}

/** La main vise un espace : ses données partent maintenant, elles seront là à l'arrivée. */
export const lireDAvance = (espace: IdEspace): void => LECTURES[espace]()
