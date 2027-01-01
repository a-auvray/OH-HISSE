/**
 * Appelle `suite` quand une police vient d'arriver : ce qui a été mesuré avec une autre est à refaire. Rien ne se
 * passe si elles étaient déjà là, ce qui est le cas de presque toutes les pages ; `document.fonts.ready`, lui,
 * répond toujours, et faisait mesurer chaque page deux fois. Rend de quoi arrêter.
 */
export function surPolice(suite: () => void): () => void {
  const polices = globalThis.document?.fonts as FontFaceSet | undefined
  if (!polices?.addEventListener) return () => undefined
  const arrivee = (e: FontFaceSetLoadEvent) => e.fontfaces.length > 0 && suite()
  polices.addEventListener('loadingdone', arrivee)
  return () => polices.removeEventListener('loadingdone', arrivee)
}
