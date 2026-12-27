import type { CSSProperties, ReactNode } from 'react'

import type { TypeSeance } from '../../../api/types'
import { COULEUR_TYPE, Marque } from './Marque'
import styles from './Plaque.module.css'

/**
 * La plaque d'une séance : un morceau d'acier à la marque de son type. Faite, elle est peinte ; à venir, elle est
 * seulement tracée. Quand la séance se fait sous les yeux, la peinture passe dessus. Elle porte son acier avec
 * elle : elle se lit sur la coque, dans l'eau et sur n'importe quel ciel.
 */
export function Plaque({
  type,
  faite = false,
  couleur,
  children,
  className,
}: {
  type: TypeSeance | null | undefined
  faite?: boolean
  /** Une couleur sans signe : ce n'est pas un type de séance (une décharge, un cycle spécifique). */
  couleur?: string
  children?: ReactNode
  className?: string | undefined
}) {
  return (
    <span
      className={[styles.plaque, className].filter(Boolean).join(' ')}
      data-faite={faite || undefined}
      data-nue={children === undefined || undefined}
      style={{ '--type': couleur ?? COULEUR_TYPE[type ?? 'volume'] } as CSSProperties}
    >
      {!couleur && <Marque type={type} forme="encre" />}
      {children}
    </span>
  )
}
