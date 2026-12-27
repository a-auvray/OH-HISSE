import type { CSSProperties } from 'react'

import styles from './Filin.module.css'

/**
 * Ce qui avance est une corde : la part faite est hissée, le reste n'est qu'un trait. Avec des nœuds, chaque nœud
 * passé est un point gagné. Le nombre s'écrit à côté : la corde ne se dit pas aux lecteurs d'écran.
 */
export function Filin({
  part,
  noeuds = 0,
  className,
}: {
  part: number
  noeuds?: number
  className?: string | undefined
}) {
  const fait = Math.max(0, Math.min(1, part))
  return (
    <span
      className={[styles.filin, className].filter(Boolean).join(' ')}
      style={{ '--part': fait } as CSSProperties}
      data-vide={fait === 0 || undefined}
      aria-hidden="true"
    >
      <i className={styles.corde} />
      {Array.from({ length: noeuds }, (_, i) => (
        <i
          key={i}
          className={styles.noeud}
          data-passe={fait >= (i + 1) / noeuds - 1e-6 || undefined}
          style={{ '--ou': (i + 1) / noeuds, '--rang': i } as CSSProperties}
        />
      ))}
    </span>
  )
}
