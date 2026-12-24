import { ListePeriodes } from './ListePeriodes'
import styles from './LectureGraphique.module.css'
import type { useAnalyse } from './useAnalyse'

type Analyse = Pick<
  ReturnType<typeof useAnalyse>,
  'definition' | 'natures' | 'nature' | 'choisirNature' | 'remarque' | 'marquees'
>

/**
 * À quelle question répond le graphique, et quel type de séance il compare. Commun à tous les thèmes : une
 * courbe ne relie que des séances de même nature.
 */
export function LectureGraphique({ analyse }: { analyse: Analyse }) {
  const { definition, natures, nature, choisirNature, remarque, marquees } = analyse
  return (
    <div className={styles.lecture}>
      <p className={styles.question}>{definition.question}</p>
      {natures.length > 0 && (
        <div className={styles.natures} role="radiogroup" aria-label="Type de séance">
          {natures.map((n) => (
            <button
              key={n.id}
              type="button"
              role="radio"
              aria-checked={n.id === nature}
              data-nature={n.id}
              onClick={() => choisirNature(n.id)}
            >
              {n.libelle} <span>{n.seances}</span>
            </button>
          ))}
        </div>
      )}
      {remarque && <p className={styles.remarque}>{remarque}</p>}
      <ListePeriodes periodes={marquees} />
    </div>
  )
}
