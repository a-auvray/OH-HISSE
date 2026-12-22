import { charge, chargeSansUnite, dateCourte, nombre } from '../../../commun/format'
import { PERIODES } from '../../../espaces/streetlifting/metriques'
import { ExplicationMax } from '../../../espaces/streetlifting/ExplicationMax'
import { useAnalyse } from '../../../espaces/streetlifting/useAnalyse'
import { Etincelle } from '../../../themes/Etincelle'
import styles from './Analyse.module.css'
import { CourbeCaracteristique } from './CourbeCaracteristique'
import { useObjectifsDuBanc } from './donnees'
import { Feuille } from './Feuille'
import { GraphiqueSerie } from './GraphiqueSerie'
import { limiteViseeDe, objectifDeLExercice, phraseLimiteVisee, referenceDepuis } from './modele'
import { Reglette } from './Reglette'

/**
 * L'analyse comme un procès-verbal : le tableau des résultats (1RM actuel, meilleur, progression),
 * la courbe caractéristique de l'exercice avec sa limite visée, puis chaque grandeur dans le temps.
 * Les données sont celles de l'analyse commune ; ici, seule la forme est propre à la variante.
 */
export function AnalyseBanc() {
  const a = useAnalyse()
  const objectifs = useObjectifsDuBanc()
  const { definition, points } = a

  const brut = a.evolution.etat === 'pret' ? a.evolution.valeur : []
  const reference = referenceDepuis(brut)
  const exerciceLu =
    a.exercices.etat === 'pret' ? a.exercices.valeur.find((e) => e.id === a.exerciceId) : undefined
  const exercice = exerciceLu?.nom
  // Développé couché, soulevé de terre : la charge est la barre seule, pas un lest.
  const externe = exerciceLu?.charge_externe ?? false
  const unite = a.metrique === 'e1rm_lest_kg' && externe ? 'kg à la barre' : definition.unite
  // Le 1RM à la barre ne demande aucune pesée.
  const etPesee = externe ? '' : ' et une pesée'
  const objectif =
    a.exerciceId !== null && objectifs.etat === 'pret'
      ? objectifDeLExercice(objectifs.valeur, a.exerciceId)
      : undefined
  const progression = a.premier && a.dernier ? a.dernier.valeur - a.premier.valeur : null
  const brutVise = objectif
    ? (objectif.progression?.pourcentage ??
      (objectif.valeur_cible_kg <= 0 ? 100 : ((a.dernier?.valeur ?? 0) / objectif.valeur_cible_kg) * 100))
    : null
  const pourcentageVise =
    brutVise !== null && Number.isFinite(brutVise)
      ? Math.round(Math.min(100, Math.max(0, brutVise)))
      : objectif
        ? 0
        : null
  const rpeParDate = new Map(
    (a.parMetrique.find((m) => m.id === 'rpe_moyen')?.points ?? []).map((p) => [p.date, p.valeur] as const),
  )
  const libellePeriode = PERIODES.find((p) => p.id === a.periode)?.libelle.toLowerCase() ?? ''

  return (
    <Feuille
      haut={
        <>
          <span className={styles.titreMors}>Procès-verbal d’analyse</span>
          {exercice && <span>Éprouvette · {exercice}</span>}
        </>
      }
      bas={
        <>
          <span>
            {points.length} mesure{points.length > 1 ? 's' : ''} · par {libellePeriode}
          </span>
          {a.dernier && <span>Dernier essai le {dateCourte(a.dernier.date)}</span>}
        </>
      }
    >
      <section className={styles.page}>
        <header className={`${styles.reserve} ${styles.filtres}`}>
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

        {a.exercices.etat === 'chargement' && (
          <p className={styles.etat} role="status">
            Lecture des exercices…
          </p>
        )}
        {a.exercices.etat === 'erreur' && (
          <p className={styles.etat} role="alert">
            {a.exercices.message}
          </p>
        )}

        <div className={styles.haut}>
          <div className={styles.resultats}>
            <ExplicationMax exerciceId={a.exerciceId} />
            <dl className={`${styles.reserve} ${styles.chiffres}`}>
              <div>
                <dt>Max estimé</dt>
                <dd className={styles.limite}>
                  {a.dernier ? `${chargeSansUnite(a.dernier.valeur, externe)} kg` : '—'}
                </dd>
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
                <dd>
                  {progression === null ? '—' : `${progression >= 0 ? '+' : ''}${nombre(progression)} kg`}
                </dd>
                <dd className={styles.detail}>
                  {a.premier ? `depuis le ${dateCourte(a.premier.date)}` : ''}
                </dd>
              </div>
            </dl>

            {objectif && pourcentageVise !== null && (
              <div className={`${styles.reserve} ${styles.visee}`}>
                <p className={styles.etiquette}>
                  Vers {charge(objectif.valeur_cible_kg, externe)} : {pourcentageVise} %{' '}
                  {externe ? 'de la charge' : 'du lest'}
                </p>
                <Reglette
                  libelle={`Progression vers la limite visée de ${charge(objectif.valeur_cible_kg, externe)}`}
                  valeur={pourcentageVise}
                  min={0}
                  max={100}
                  pas={5}
                  texte={`${pourcentageVise} % ${externe ? 'de la charge visée' : 'du lest visé'}`}
                />
                {a.dernier && (
                  <p className={styles.phrase}>
                    {phraseLimiteVisee(a.dernier.valeur, objectif.valeur_cible_kg, externe)}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className={styles.caracteristique}>
            {reference && exercice ? (
              <CourbeCaracteristique
                exercice={exercice}
                e1rmTotal={reference.e1rmTotal}
                e1rmLest={reference.e1rmLest}
                externe={externe}
                series={[]}
                limiteVisee={objectif ? limiteViseeDe(reference, objectif.valeur_cible_kg, externe) : null}
                nomTrace="analyse-courbe"
              />
            ) : (
              a.evolution.etat === 'pret' && (
                <p className={`${styles.reserve} ${styles.vide}`}>
                  La courbe caractéristique demande une série courte et dure, notée en RPE{etPesee}.
                </p>
              )
            )}
          </div>
        </div>

        <div className={styles.corps}>
          <ul className={`${styles.reserve} ${styles.rail}`} aria-label="Grandeurs">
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

          <div className={styles.planche}>
            {a.evolution.etat === 'erreur' && (
              <p className={`${styles.reserve} ${styles.etat}`} role="alert">
                {a.evolution.message}
              </p>
            )}
            {a.evolution.etat === 'pret' && points.length === 0 && (
              <p className={`${styles.reserve} ${styles.vide}`}>
                Pas encore de données pour ce choix. Le 1RM demande une série courte et dure, notée en RPE
                {etPesee}.
              </p>
            )}
            {points.length > 0 && (
              <GraphiqueSerie
                key={`${a.exerciceId}-${a.metrique}-${a.periode}`}
                points={points}
                unite={unite}
                libelle={definition.libelle}
                barres={a.metrique === 'tonnage_kg'}
                rpeParDate={a.metrique === 'tonnage_kg' ? rpeParDate : undefined}
                nomTrace="analyse-serie"
              />
            )}
          </div>
        </div>
      </section>
    </Feuille>
  )
}
