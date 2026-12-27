import { useEffect, useRef, useState } from 'react'

import type { SeanceSupprimee } from '../../../../api/types'
import { dateLongue } from '../../../../commun/format'
import { Marque } from '../../pieces/Marque'
import styles from '../Calendrier.module.css'

/** Les séances supprimées, au pied du mois : chacune revient d'un geste, telle qu'elle était. */
export function Corbeille({
  seances,
  remettre,
}: {
  seances: readonly SeanceSupprimee[]
  remettre: (s: SeanceSupprimee) => void
}) {
  const [ouverte, setOuverte] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!ouverte) return
    const ailleurs = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOuverte(false)
    }
    document.addEventListener('pointerdown', ailleurs)
    return () => document.removeEventListener('pointerdown', ailleurs)
  }, [ouverte])
  if (seances.length === 0) return null

  return (
    <div
      ref={ref}
      className={styles.corbeille}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !ouverte) return
        e.preventDefault()
        e.stopPropagation()
        setOuverte(false)
        ref.current?.querySelector('button')?.focus()
      }}
    >
      <button type="button" aria-expanded={ouverte} onClick={() => setOuverte(!ouverte)}>
        {seances.length} supprimée{seances.length > 1 ? 's' : ''}
      </button>
      {ouverte && (
        <ul aria-label="Séances supprimées">
          {seances.map((s) => (
            <li key={`${s.seance_id}-${s.bloc_id}-${s.rang_modele}`}>
              <div>
                <b>
                  <Marque type={s.type_seance} /> {s.titre}
                </b>
                <span>
                  {dateLongue(s.date)}
                  {s.seance_id == null && ', au programme'}
                </span>
              </div>
              <button
                type="button"
                className={styles.bouton}
                aria-label={`Remettre ${s.titre}, ${dateLongue(s.date)}`}
                onClick={() => {
                  setOuverte(false)
                  remettre(s)
                }}
              >
                Remettre
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
