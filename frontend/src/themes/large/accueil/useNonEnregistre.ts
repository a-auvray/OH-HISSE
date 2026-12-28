import { type FocusEvent, useCallback, useEffect, useRef } from 'react'

import { ECRITURE } from '../../../api/client'

type Champ = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement

const valeur = (c: Champ): string =>
  c instanceof HTMLInputElement && (c.type === 'checkbox' || c.type === 'radio') ? `${c.checked}` : c.value

/**
 * Ce qu'on a écrit dans un formulaire de la page sans l'avoir envoyé. La séance qu'on saisit n'en est pas :
 * elle a son brouillon, on la retrouve en revenant.
 */
export function useNonEnregistre() {
  const avant = useRef(new Map<Champ, string>())
  useEffect(() => {
    const champs = avant.current
    const envoye = () => champs.clear()
    window.addEventListener(ECRITURE, envoye)
    return () => window.removeEventListener(ECRITURE, envoye)
  }, [])

  const noter = useCallback((e: FocusEvent) => {
    const c = e.target as Element
    if (!(
      c instanceof HTMLInputElement ||
      c instanceof HTMLTextAreaElement ||
      c instanceof HTMLSelectElement
    ))
      return
    if (c.form && !c.form.hasAttribute('data-saisie') && !avant.current.has(c))
      avant.current.set(c, valeur(c))
  }, [])

  const reste = useCallback(
    () => [...avant.current].some(([c, v]) => c.isConnected && valeur(c) !== v && valeur(c).trim() !== ''),
    [],
  )
  return { noter, reste }
}
