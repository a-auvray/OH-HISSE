import { chargeSansUnite, dateCourte, nombre } from '../commun/format'
import { useLargeur } from '../commun/useLargeur'
import { Courbe } from '../espaces/streetlifting/Courbe'
import { PERIODES } from '../espaces/streetlifting/metriques'
import { ExplicationMax } from '../espaces/streetlifting/ExplicationMax'
import { useAnalyse } from '../espaces/streetlifting/useAnalyse'
import { Etincelle } from './Etincelle'

/** Les classes que la mise en page attend : chaque thème fournit une feuille de style qui les définit. */
export type StylesAnalyse = Readonly<Record<string, string | undefined>>

/**
 * L'analyse d'un thème qui la dessine par sa feuille de style : trois chiffres, le
 * rail des grandeurs à côté, une grande courbe. La structure est commune, le
 * thème ne choisit que la forme (traits, plaques, couleurs, polices).
 */
export function AnalyseThemee({ styles }: { styles: StylesAnalyse }) {
  const a = useAnalyse()
  const [cadre, largeur] = useLargeur<HTMLDivElement>()
  const { definition, points } = a
  // Développé couché et soulevé de terre : la charge est la barre seule, pas un lest.
  const externe =
    a.exercices.etat === 'pret' &&
    (a.exercices.valeur.find((e) => e.id === a.exerciceId)?.charge_externe ?? false)
  const unite = a.metrique === 'e1rm_lest_kg' && externe ? 'kg à la barre' : definition.unite
  const progression = a.premier && a.dernier ? a.dernier.valeur - a.premier.valeur : null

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
          {PERIODES.map((p) => (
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

      <ExplicationMax exerciceId={a.exerciceId} />
      <dl className={styles.chiffres}>
        <div>
          <dt>Max estimé</dt>
          <dd>{a.dernier ? `${chargeSansUnite(a.dernier.valeur, externe)} kg` : '—'}</dd>
          <dd className={styles.detail}>
            {a.dernier ? `le ${dateCourte(a.dernier.date)}` : 'pas encore estimé'}
          </dd>
        </div>
        <div>
          <dt>Record</dt>
          <dd>{a.meilleur ? `${chargeSansUnite(a.meilleur.valeur, externe)} kg` : '—'}</dd>
          <dd className={styles.detail}>{a.meilleur ? `le ${dateCourte(a.meilleur.date)}` : ''}</dd>
        </div>
        <div>
          <dt>Progression</dt>
          <dd>{progression === null ? '—' : `${progression >= 0 ? '+' : ''}${nombre(progression)} kg`}</dd>
          <dd className={styles.detail}>{a.premier ? `depuis le ${dateCourte(a.premier.date)}` : ''}</dd>
        </div>
      </dl>

      <div className={styles.corps}>
        <ul className={styles.rail} aria-label="Grandeurs">
          {a.parMetrique.map((m) => (
            <li key={m.id}>
              <button
                type="button"
                aria-pressed={m.id === a.metrique}
                onClick={() => a.choisirMetrique(m.id)}
              >
                <span className={styles.nomMetrique}>{m.libelle}</span>
                <Etincelle valeurs={m.points.map((p) => p.valeur)} />
                <span className={styles.derniere}>
                  {m.points.length > 0 ? nombre(m.points.at(-1)?.valeur ?? 0) : '—'}
                </span>
              </button>
            </li>
          ))}
        </ul>

        <figure className={styles.planche}>
          <figcaption>
            {definition.libelle} · {unite}
          </figcaption>
          {a.evolution.etat === 'erreur' && <p className={styles.vide}>{a.evolution.message}</p>}
          {a.evolution.etat === 'pret' && points.length === 0 && (
            <p className={styles.vide}>
              Pas encore de données pour ce choix. Le 1RM demande une série courte et dure, notée en RPE, et
              une pesée.
            </p>
          )}
          <div ref={cadre}>
            {points.length > 0 && largeur > 0 && (
              <Courbe
                key={`${a.exerciceId}-${a.metrique}-${a.periode}`}
                points={points}
                largeur={largeur}
                hauteur={380}
                unite={unite}
              />
            )}
          </div>
        </figure>
      </div>
    </section>
  )
}
