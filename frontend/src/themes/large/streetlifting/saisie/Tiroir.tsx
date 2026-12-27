import { type ReactNode, useEffect, useId, useLayoutEffect, useRef } from 'react'

import styles from './Saisie.module.css'

/** Un mot souligné de la ligne du bas, et ce qu'il ouvre au-dessus de lui. Échap ou un clic ailleurs referme. */
export function Tiroir({
  nom,
  libelle,
  ouvert,
  ouvrir,
  aDroite,
  children,
}: {
  /** Ce que c'est, pour un lecteur d'écran. */
  nom: string
  /** Ce qui est écrit : la valeur du moment. */
  libelle: string
  ouvert: boolean
  ouvrir: (ouvert: boolean) => void
  aDroite?: boolean
  children: ReactNode
}) {
  const boite = useRef<HTMLDivElement>(null)
  const bouton = useRef<HTMLButtonElement>(null)
  const id = useId()
  const fermer = useRef(ouvrir)
  useLayoutEffect(() => {
    fermer.current = ouvrir
  })
  useEffect(() => {
    if (!ouvert) return
    const dedans = boite.current?.querySelector<HTMLElement>('[role="group"]')
    const premier =
      dedans?.querySelector<HTMLElement>('[aria-pressed="true"]') ??
      dedans?.querySelector<HTMLElement>('textarea, input, button')
    premier?.focus({ preventScroll: true })
    premier?.scrollIntoView?.({ block: 'nearest' })
    const ailleurs = (e: globalThis.PointerEvent) => {
      if (!boite.current?.contains(e.target as Node)) fermer.current(false)
    }
    window.addEventListener('pointerdown', ailleurs, true)
    return () => window.removeEventListener('pointerdown', ailleurs, true)
  }, [ouvert])
  return (
    <div
      ref={boite}
      className={styles.groupe}
      data-tiroir
      onKeyDown={(e) => {
        if (!ouvert) return
        if (e.key === 'Escape') {
          e.preventDefault()
          e.stopPropagation()
          ouvrir(false)
          bouton.current?.focus()
        }
        const el = e.target as HTMLElement
        if (!['ArrowDown', 'ArrowUp'].includes(e.key) || !el.closest('[role="group"] button')) return
        e.preventDefault()
        const boutons = [...boite.current!.querySelectorAll<HTMLElement>('[role="group"] button')]
        boutons[boutons.indexOf(el) + (e.key === 'ArrowDown' ? 1 : -1)]?.focus()
      }}
    >
      <button
        ref={bouton}
        type="button"
        className={styles.lien}
        aria-expanded={ouvert}
        aria-controls={ouvert ? id : undefined}
        aria-label={`${nom} : ${libelle}`}
        onClick={() => ouvrir(!ouvert)}
      >
        <span>{libelle}</span>
      </button>
      {ouvert && (
        <div
          id={id}
          className={styles.tiroir}
          role="group"
          aria-label={nom}
          data-droite={aDroite || undefined}
        >
          {children}
        </div>
      )}
    </div>
  )
}
