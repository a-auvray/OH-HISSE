import { type ReactNode, useEffect, useRef, useState } from 'react'

import styles from './Fanion.module.css'

/**
 * Le rappel dans une page qui lui garde une place : un fanion ambre à deux pointes, replié sur son titre. Il ne
 * recouvre rien ; on le déplie d'un clic, on le replie d'un clic à côté ou d'Échap.
 */
export function Fanion({ titres, children }: { titres: readonly string[]; children: ReactNode }) {
  const [ouvert, setOuvert] = useState(false)
  const cadre = useRef<HTMLElement>(null)
  const bouton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!ouvert) return
    const ailleurs = (e: PointerEvent) => {
      if (!cadre.current?.contains(e.target as Node)) setOuvert(false)
    }
    const auClavier = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      // Échap replie le fanion ; il ne ramène pas en plus à l'accueil.
      e.preventDefault()
      setOuvert(false)
      bouton.current?.focus()
    }
    document.addEventListener('pointerdown', ailleurs, true)
    document.addEventListener('keydown', auClavier)
    return () => {
      document.removeEventListener('pointerdown', ailleurs, true)
      document.removeEventListener('keydown', auClavier)
    }
  }, [ouvert])

  return (
    <aside className={styles.fanion} aria-label="Rappel" ref={cadre}>
      <button
        type="button"
        ref={bouton}
        className={styles.replie}
        aria-expanded={ouvert}
        aria-label={`${titres.length > 1 ? `${titres.length} rappels` : 'Un rappel'} : ${titres.join(', ')}`}
        onClick={() => setOuvert(!ouvert)}
      >
        <span className={styles.titre}>{titres[0]}</span>
        <b data-seul={titres.length === 1 || undefined}>{titres.length}</b>
      </button>
      {ouvert && (
        <div className={styles.etoffe} role="dialog" aria-label="Ce qui attend">
          {children}
        </div>
      )}
    </aside>
  )
}

/** Une réponse plus courte que cela tient dans la place du fanion, sans pendre sur la page. */
const COURTE = 40

/** Ce que le rappel répond quand on le reporte : la même étoffe, le temps de lire. */
export function Reponse({ children }: { children: string }) {
  return (
    <div className={styles.fanion}>
      <p
        className={`${styles.etoffe} ${styles.reponse}`}
        data-court={children.length < COURTE || undefined}
        role="status"
      >
        {children}
      </p>
    </div>
  )
}
