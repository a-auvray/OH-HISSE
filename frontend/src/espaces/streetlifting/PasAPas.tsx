import { type PointerEvent, type ReactNode, useContext, useEffect, useRef } from 'react'

import { ContexteTheme } from '../../themes/contexte'
import styles from './PasAPas.module.css'

/**
 * Le large : un grand chiffre entre un moins et un plus. Garder le bouton enfoncé fait défiler. Au clavier,
 * le champ suffit : les deux boutons ne prennent pas le focus. Les autres thèmes gardent le champ seul.
 */
export function PasAPas({
  nom,
  cran,
  changer,
  children,
}: {
  nom: string
  /** La valeur d'après, dans un sens ou dans l'autre. */
  cran: (sens: 1 | -1) => string | null
  changer: (valeur: string) => void
  children: ReactNode
}) {
  const large = useContext(ContexteTheme)?.id === 'large'
  const minuterie = useRef(0)
  const appliquer = useRef<(sens: 1 | -1) => void>(() => undefined)
  useEffect(() => {
    appliquer.current = (sens) => {
      const valeur = cran(sens)
      if (valeur !== null) changer(valeur)
    }
  })
  useEffect(() => () => clearTimeout(minuterie.current), [])
  if (!large) return children

  const lacher = () => clearTimeout(minuterie.current)
  const appuyer = (sens: 1 | -1) => (e: PointerEvent) => {
    if (e.button !== 0) return
    appliquer.current(sens)
    const repeter = (delai: number) => {
      minuterie.current = window.setTimeout(() => {
        appliquer.current(sens)
        repeter(85)
      }, delai)
    }
    lacher()
    repeter(420)
  }
  const bouton = (sens: 1 | -1) => (
    <button
      type="button"
      className={styles.pas}
      tabIndex={-1}
      aria-label={`${nom} : ${sens > 0 ? 'plus' : 'moins'}`}
      disabled={cran(sens) === null}
      onPointerDown={appuyer(sens)}
      onPointerUp={lacher}
      onPointerLeave={lacher}
      onPointerCancel={lacher}
      onClick={(e) => {
        // La souris a déjà agi à l'appui ; un lecteur d'écran n'envoie que le clic.
        if (e.detail === 0) appliquer.current(sens)
      }}
    >
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path d={sens > 0 ? 'M8 3v10M3 8h10' : 'M3 8h10'} />
      </svg>
    </button>
  )
  return (
    <span className={styles.pasAPas}>
      {bouton(-1)}
      {children}
      {bouton(1)}
    </span>
  )
}
