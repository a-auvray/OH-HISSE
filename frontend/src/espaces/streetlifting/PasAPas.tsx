import { type PointerEvent, type ReactNode, useContext, useEffect, useRef } from 'react'

import { ContexteTheme } from '../../themes/contexte'
import styles from './PasAPas.module.css'

/**
 * Le large : un grand chiffre entre un moins et un plus. Garder le bouton enfoncé fait défiler. Au clavier,
 * le champ suffit : les deux boutons ne prennent pas le focus. Les autres thèmes gardent le champ seul.
 *
 * La souris agit dès l'appui. Au doigt, on ne sait pas encore si le geste touche ou fait défiler la page : le
 * cran attend le clic, que le navigateur n'envoie pas après un défilement.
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
  /** Vrai si l'appui en cours a déjà changé la valeur : le clic qui suit n'a plus rien à faire. */
  const aAgi = useRef(true)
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
    aAgi.current = e.pointerType === 'mouse'
    if (aAgi.current) appliquer.current(sens)
    const repeter = (delai: number) => {
      minuterie.current = window.setTimeout(() => {
        aAgi.current = true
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
        // Un lecteur d'écran n'envoie que le clic, sans appui avant.
        if (e.detail === 0 || !aAgi.current) appliquer.current(sens)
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
