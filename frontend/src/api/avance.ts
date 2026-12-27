/*
 * Des réponses demandées un peu avant d'être utiles : au moment où l'on attrape le paysage, la page d'arrivée
 * n'est pas encore là, mais on sait déjà ce qu'elle va lire. Chacune sert une fois, peu de temps, et jamais
 * après une écriture. Si l'avance a échoué, la page demande comme d'habitude.
 */

/** Passé ce délai, on redemande : ce qui est à l'écran doit être d'aujourd'hui. */
const FRAICHEUR = 12_000

const reserve = new Map<string, { quand: number; reponse: Promise<Response | null> }>()

/** Envoie cette lecture d'avance, sauf si la même est déjà en route. */
export function demanderDAvance(requete: Request): void {
  const deja = reserve.get(requete.url)
  if (deja && Date.now() - deja.quand < FRAICHEUR) return
  const reponse = globalThis.fetch(requete).then(
    (r) => (r.ok ? r : null),
    () => null,
  )
  reserve.set(requete.url, { quand: Date.now(), reponse })
}

/** La réponse déjà demandée pour cette requête, s'il y en a une ; sinon null. */
export function prendreDAvance(requete: Request): Promise<Response | null> | null {
  if (requete.method !== 'GET') {
    reserve.clear()
    return null
  }
  const deja = reserve.get(requete.url)
  if (!deja) return null
  reserve.delete(requete.url)
  return Date.now() - deja.quand < FRAICHEUR ? deja.reponse : null
}
