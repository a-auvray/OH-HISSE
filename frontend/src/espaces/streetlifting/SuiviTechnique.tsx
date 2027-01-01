import type { SuiviTechnique as Suivi } from '../../api/types'
import { dateCourte } from '../../commun/format'
import { comparerLesPrises, direMaintien, direMenton, lireLeMenton, parPrise } from './technique'
import styles from './SuiviTechnique.module.css'

/** Ce qui se voit d'un coup d'œil ; au-delà, la réponse suffit. */
const LIGNES = 6

/** Les maintiens, prise contre prise, et le passage du menton séance après séance. Commun à tous les thèmes. */
export function SuiviTechnique({ suivi }: { suivi: Suivi | null }) {
  if (!suivi) return null
  const { maintiens, mentons } = suivi
  const plusLong = Math.max(1, ...maintiens.map((m) => m.duree_s))
  return (
    <div className={styles.suivi}>
      {maintiens.length > 0 && (
        <section aria-label="Maintiens">
          <h3>Dans quelle prise je tiens le plus longtemps ?</h3>
          <p>{comparerLesPrises(maintiens)}</p>
          <div className={styles.prises}>
            {parPrise(maintiens).map((p) => (
              <div key={p.nom}>
                <h4>{p.nom}</h4>
                <ul>
                  {p.maintiens.slice(0, LIGNES).map((m, i) => (
                    <li key={i}>
                      <span>{dateCourte(m.date)}</span>
                      <i style={{ width: `${(m.duree_s / plusLong) * 100}%` }} aria-hidden="true" />
                      <b>{direMaintien(m)}</b>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}
      {mentons.length > 0 && (
        <section aria-label="Passage du menton">
          <h3>Est-ce que mon menton passe la barre ?</h3>
          <p>{lireLeMenton(mentons)}</p>
          <ul>
            {mentons
              .slice(-LIGNES)
              .toReversed()
              .map((m) => (
                <li key={m.seance_id}>
                  <span>{dateCourte(m.date)}</span>
                  <span className={styles.cases} aria-hidden="true">
                    {(['oui', 'limite', 'non'] as const).flatMap((quoi) =>
                      Array.from({ length: m[quoi] }, (_, i) => <i key={`${quoi}${i}`} data-quoi={quoi} />),
                    )}
                  </span>
                  <b>{direMenton(m)}</b>
                </li>
              ))}
          </ul>
        </section>
      )}
    </div>
  )
}
