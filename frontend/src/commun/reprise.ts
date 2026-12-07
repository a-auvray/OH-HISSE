/** Ce que l'on lit d'une réponse d'openapi-fetch pour décider si l'on réessaie. */
export interface ReponseApi<T> {
  data?: T
  error?: unknown
  response: { status: number }
}

interface Options {
  /** Nombre d'appels au total, le premier compris. */
  essais?: number
  /** Attente avant le deuxième appel ; elle double ensuite à chaque fois. */
  delaiMs?: number
}

const attendre = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/**
 * Rejoue un appel dont l'échec peut être passager : le réseau qui n'est pas encore prêt (la fenêtre
 * s'ouvre avant que Windows ait fini de se connecter), ou le serveur qui répond 5xx parce que son
 * fournisseur météo ne répond pas. Une erreur définitive (404, 422…) n'est jamais rejouée.
 *
 * Pendant les nouveaux essais l'appelant reste « en chargement » : l'écran n'affiche pas d'erreur qui
 * disparaîtrait une seconde plus tard.
 */
export async function avecReprise<T>(
  appeler: () => Promise<ReponseApi<T>>,
  { essais = 3, delaiMs = 800 }: Options = {},
): Promise<ReponseApi<T>> {
  let derniereReponse: ReponseApi<T> | undefined
  let derniereErreur: unknown
  for (let essai = 1; essai <= essais; essai++) {
    try {
      const reponse = await appeler()
      if (reponse.data !== undefined || reponse.response.status < 500) return reponse
      derniereReponse = reponse
      derniereErreur = undefined
    } catch (erreur) {
      derniereErreur = erreur
    }
    if (essai < essais) await attendre(delaiMs * 2 ** (essai - 1))
  }
  if (derniereErreur !== undefined) throw derniereErreur
  return derniereReponse as ReponseApi<T>
}
