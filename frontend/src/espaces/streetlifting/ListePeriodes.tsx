import type { PeriodeColoree } from '../../api/types'
import { datesDe } from './periodes'
import styles from './Periodes.module.css'

/** Les périodes nommées et datées ; chacune s'ouvre si on dit quoi en faire. */
export function ListePeriodes({
  periodes,
  ouvrir,
}: {
  periodes: readonly PeriodeColoree[]
  ouvrir?: (p: PeriodeColoree) => void
}) {
  if (periodes.length === 0) return null
  return (
    <ul
      className={styles.liste}
      data-serree={periodes.length > 3 || undefined}
      aria-label="Périodes coloriées"
    >
      {periodes.map((p) => {
        const [dates, duree] = datesDe(p).split(' · ')
        const contenu = (
          <>
            <span className={styles.pastille} aria-hidden="true" />
            <b>{p.libelle}</b>
            <span>
              {dates}
              {duree && <span className={styles.duree}> · {duree}</span>}
            </span>
          </>
        )
        return (
          <li key={p.id} data-periode={p.couleur}>
            {ouvrir ? (
              <button
                type="button"
                className={styles.periode}
                title="Modifier ou supprimer"
                onClick={() => ouvrir(p)}
              >
                {contenu}
              </button>
            ) : (
              <span className={styles.periode}>{contenu}</span>
            )}
          </li>
        )
      })}
    </ul>
  )
}
