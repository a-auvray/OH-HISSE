import { useSyncExternalStore } from 'react'

/*
 * Où se pose le rappel. Un thème peut lui réserver une place dans sa mise en page : il s'y range, replié, et ne
 * recouvre plus rien. Sans place réservée, la barre reste au bas de l'écran.
 */
let places: HTMLElement[] = []
const abonnes = new Set<() => void>()

function poser(suivantes: HTMLElement[]): void {
  places = suivantes
  for (const prevenir of abonnes) prevenir()
}

/** Une page offre une place ; la dernière arrivée l'emporte. Rend de quoi la reprendre. */
export function offrirPlace(el: HTMLElement): () => void {
  poser([...places, el])
  return () => poser(places.filter((p) => p !== el))
}

const abonner = (suite: () => void) => {
  abonnes.add(suite)
  return () => abonnes.delete(suite)
}

export const usePlace = (): HTMLElement | null => useSyncExternalStore(abonner, () => places.at(-1) ?? null)
