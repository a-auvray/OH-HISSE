import { type ReactNode, useEffect, useRef } from 'react'

import depliant from '../commun/Depliant.module.css'
import styles from './Compte.module.css'

interface Props {
  titre: string
  /** La valeur du réglage, lisible sans ouvrir. */
  valeur?: ReactNode
  /** Quelque chose est écrit et n'est pas envoyé : la ligne le dit, même refermée. */
  enAttente?: boolean
  /** Le lien qui mène à la page a demandé cette ligne : elle s'ouvre et vient à l'écran. */
  demandee?: boolean
  children: ReactNode
}

/**
 * Un réglage : son nom, sa valeur à droite, et de quoi le changer quand on touche la ligne. Même geste et même
 * chevron que les autres dépliants (commun/Depliant) ; en plus, une seule ligne est ouverte à la fois. Refermée,
 * elle garde ce qu'on y a écrit.
 */
export function Ligne({ titre, valeur, enAttente = false, demandee = false, children }: Props) {
  const ligne = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    if (!demandee || !ligne.current) return
    ligne.current.open = true
    ligne.current.scrollIntoView?.({ block: 'nearest' })
  }, [demandee])
  return (
    <details ref={ligne} name="compte" className={`${depliant.depliant} ${styles.ligne}`}>
      <summary>
        <h2>{titre}</h2>
        <span className={styles.valeur} data-attente={enAttente || undefined}>
          {enAttente ? 'pas encore enregistré' : valeur}
        </span>
      </summary>
      <div className={styles.dedans}>{children}</div>
    </details>
  )
}
