import styles from './Blocs.module.css'

/** Le point entre deux informations d'une même ligne. Un thème peut l'écrire autrement (une virgule, un blanc). */
export const Point = () => <span className={styles.point}>{' · '}</span>
