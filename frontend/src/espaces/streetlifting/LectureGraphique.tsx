import { repondre } from './AnalyseReponse'
import { ListePeriodes } from './ListePeriodes'
import styles from './LectureGraphique.module.css'
import type { useAnalyse } from './useAnalyse'

type Analyse = Pick<
  ReturnType<typeof useAnalyse>,
  | 'definition'
  | 'natures'
  | 'nature'
  | 'choisirNature'
  | 'remarque'
  | 'marquees'
  | 'points'
  | 'premier'
  | 'dernier'
  | 'meilleur'
  | 'externe'
>

/**
 * À quelle question répond le graphique, la réponse en une phrase, et quel type de séance il compare. Commun à tous les thèmes : une
 * courbe ne relie que des séances de même nature.
 */
export function LectureGraphique({ analyse }: { analyse: Analyse }) {
  const { definition, natures, nature, choisirNature, remarque, marquees } = analyse
  const reponse = repondre(analyse)
  return (
    <div className={styles.lecture}>
      <p className={styles.question}>{definition.question}</p>
      {reponse && (
        <p className={styles.reponse} data-reponse>
          {reponse}
        </p>
      )}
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
      {remarque && (
        <p className={styles.remarque} data-remarque>
          {remarque}
        </p>
      )}
      <ListePeriodes periodes={marquees} />
    </div>
  )
}
