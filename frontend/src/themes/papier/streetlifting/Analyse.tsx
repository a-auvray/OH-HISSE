import { Depliant } from '../../../commun/Depliant'
import { chargeSansUnite, dateCourte, nombre } from '../../../commun/format'
import { useLargeur } from '../../../commun/useLargeur'
import { ExplicationMax } from '../../../espaces/streetlifting/ExplicationMax'
import { LectureGraphique } from '../../../espaces/streetlifting/LectureGraphique'
import { SuiviTechnique } from '../../../espaces/streetlifting/SuiviTechnique'
import { titreTechnique } from '../../../espaces/streetlifting/technique'
import { useTechnique } from '../../../espaces/streetlifting/useTechnique'
import { useAnalyse } from '../../../espaces/streetlifting/useAnalyse'
import { echelle } from '../courbe'
import styles from './Analyse.module.css'
import { Planche } from './Planche'

/** Une miniature : la forme d'une grandeur, pour la comparer d'un coup d'œil avant de la mettre sur la planche. */
function Miniature({ points }: { points: readonly { valeur: number }[] }) {
  if (points.length < 2) return <svg className={styles.miniature} viewBox="0 0 120 34" aria-hidden="true" />
  const valeurs = points.map((p) => p.valeur)
  const [min, max] = [Math.min(...valeurs), Math.max(...valeurs)]
  const trace = valeurs
    .map(
      (v, i) =>
        `${echelle(i, 0, valeurs.length - 1, 2, 118).toFixed(1)},${echelle(v, min, max, 30, 4).toFixed(1)}`,
    )
    .join(' L')
  return (
    <svg className={styles.miniature} viewBox="0 0 120 34" aria-hidden="true">
      <path d={`M${trace}`} fill="none" />
    </svg>
  )
}

/**
 * L'analyse en une seule grande planche : la question, sa réponse, la courbe, et le calcul du max dessous. À côté,
 * le max en grand et le rail des autres grandeurs, sans jamais un tableau de bord.
 */
export function AnalysePapier() {
  const a = useAnalyse()
  const suivi = useTechnique(a.exerciceId)
  const [cadre, largeur] = useLargeur<HTMLDivElement>()
  const { definition, points, externe, unite } = a
  const vide = a.evolution.etat === 'pret' && points.length === 0

  return (
    <section className={styles.page}>
      <header className={styles.filtres}>
        <div className={styles.choix} role="radiogroup" aria-label="Exercice">
          {a.exercices.etat === 'pret' &&
            a.exercices.valeur.map((e) => (
              <button
                key={e.id}
                type="button"
                role="radio"
                aria-checked={e.id === a.exerciceId}
                onClick={() => a.choisirExercice(e.id)}
              >
                {e.nom}
              </button>
            ))}
        </div>
        <div className={styles.choix} role="radiogroup" aria-label="Période">
          {a.periodes.map((p) => (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={p.id === a.periode}
              onClick={() => a.choisirPeriode(p.id)}
            >
              {p.libelle}
            </button>
          ))}
        </div>
      </header>

      <div className={styles.corps}>
        <div>
          <dl className={styles.max}>
            <dt>Max estimé</dt>
            <dd>{a.dernier ? `${chargeSansUnite(a.dernier.valeur, externe)} kg` : '—'}</dd>
            <dd className={styles.detail}>
              {a.dernier ? `le ${dateCourte(a.dernier.date)}` : 'pas encore estimé'}
            </dd>
          </dl>
          <ul className={styles.rail} aria-label="Grandeurs">
            {a.parMetrique.map((m) => {
              const fin = m.id === 'e1rm_lest_kg' ? a.dernier : m.points.at(-1)
              return (
                <li key={m.id}>
                  <button
                    type="button"
                    aria-pressed={m.id === a.metrique}
                    onClick={() => a.choisirMetrique(m.id)}
                  >
                    <span className={styles.nomMetrique}>{m.libelle}</span>
                    <Miniature points={m.points} />
                    <span className={styles.derniere}>
                      {fin
                        ? m.unite === 'kg de lest'
                          ? chargeSansUnite(fin.valeur, externe)
                          : nombre(fin.valeur)
                        : '—'}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>

        <figure className={styles.planche}>
          <figcaption>
            {definition.libelle} · {unite}
          </figcaption>
          <LectureGraphique analyse={a} />
          {a.evolution.etat === 'erreur' && <p className={styles.vide}>{a.evolution.message}</p>}
          {vide && <p className={styles.vide}>{a.vide}</p>}
          <div ref={cadre}>
            {points.length > 0 && largeur > 0 && (
              <Planche
                key={a.cle}
                points={points}
                largeur={largeur}
                hauteur={400}
                unite={unite}
                barres={a.barres}
                bandes={a.bandes}
              />
            )}
          </div>
          {a.metrique === 'e1rm_lest_kg' &&
            (vide ? (
              <ExplicationMax exerciceId={a.exerciceId} />
            ) : (
              <Depliant titre="D’où vient ce max ?">
                <ExplicationMax exerciceId={a.exerciceId} deplie />
              </Depliant>
            ))}
          {suivi && (
            <Depliant titre={titreTechnique(suivi)} ouvert>
              <SuiviTechnique suivi={suivi} />
            </Depliant>
          )}
        </figure>
      </div>
    </section>
  )
}
