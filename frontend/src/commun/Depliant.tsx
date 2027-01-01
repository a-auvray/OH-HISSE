import type { ReactNode } from 'react'

import styles from './Depliant.module.css'

interface Props {
  /** Dit ce qu'on trouvera dessous (« Le calcul », « Les 5 gestes »), jamais « Voir plus ». */
  titre: ReactNode
  /** Une valeur ou un compte lisible sans ouvrir, à droite du titre. */
  apercu?: ReactNode
  ouvert?: boolean
  className?: string
  children: ReactNode
}

/**
 * Un détail replié sous une ligne qui l'annonce : la page dit l'essentiel, le reste est à un geste. La même
 * pièce partout, pour que ce geste s'apprenne une seule fois. Au clavier : Entrée ou Espace.
 */
export function Depliant({ titre, apercu, ouvert, className, children }: Props) {
  return (
    <details
      className={className ? `${styles.depliant} ${className}` : styles.depliant}
      open={ouvert || undefined}
    >
      <summary>
        <span className={styles.titre}>{titre}</span>
        {apercu !== undefined && <span className={styles.apercu}>{apercu}</span>}
      </summary>
      <div className={styles.dedans}>{children}</div>
    </details>
  )
}
