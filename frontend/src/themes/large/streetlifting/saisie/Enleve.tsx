import { majuscule } from './mots'
import styles from './Saisie.module.css'
import type { Ecriture } from './useEcriture'

/** Ce qu'on vient d'enlever, tant qu'on peut encore le remettre. */
export function Enleve({ ecriture }: { ecriture: Ecriture }) {
  if (!ecriture.enleve) return null
  return (
    <p className={styles.enleve} role="status">
      {majuscule(ecriture.enleve)} : enlevé.{' '}
      <button type="button" className={styles.lien} onClick={ecriture.remettre}>
        Remettre
      </button>
    </p>
  )
}
