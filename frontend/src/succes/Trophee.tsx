import { Link } from 'react-router'

import styles from './Succes.module.css'

/** Le chemin vers la vitrine, discret, à côté du point des réglages ; commun à tous les thèmes. */
export function Trophee() {
  return (
    <Link className={styles.trophee} data-trophee to="/succes" aria-label="Mes succès" title="Mes succès">
      ★
    </Link>
  )
}
