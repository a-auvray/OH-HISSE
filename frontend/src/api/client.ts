/**
 * Unique point de contact avec le backend.
 *
 * `API_URL` est la seule constante à changer pour passer du local à la
 * production (leçon du site tableaux). En développement, Vite redirige `/api`
 * vers FastAPI : le frontend et l'API partagent la même origine, ce qui permet
 * au cookie de session httpOnly de circuler sans configuration particulière.
 */
import createClient from 'openapi-fetch'

import { prendreDAvance } from './avance'
import type { paths } from './schema'

export const API_URL: string = import.meta.env.VITE_API_URL || window.location.origin

export const api = createClient<paths>({
  baseUrl: API_URL,
  credentials: 'include',
  // Résolu à chaque appel (et non à la création) : les tests peuvent simuler le réseau.
  fetch: (requete) =>
    prendreDAvance(requete)?.then((r) => r ?? globalThis.fetch(requete)) ?? globalThis.fetch(requete),
})

/** Émis après chaque enregistrement réussi : a-t-il débloqué un succès, répondu à un rappel ? */
export const ECRITURE = 'oh-hisse:ecriture'

api.use({
  onResponse({ request, response }) {
    const chemin = new URL(request.url).pathname
    if (
      request.method !== 'GET' &&
      response.ok &&
      !/^\/api\/(succes|auth|rappels\/(montre|vu|reporter))\b/.test(chemin)
    ) {
      window.dispatchEvent(new Event(ECRITURE))
    }
  },
})
