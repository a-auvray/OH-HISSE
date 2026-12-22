import { chargeSansUnite, dateCourte, nombre } from '../../commun/format'
import { useLargeur } from '../../commun/useLargeur'
import styles from './Analyse.module.css'
import { Courbe } from './Courbe'
import { METRIQUES, PERIODES } from './metriques'
import ui from './ui.module.css'
import { ExplicationMax } from './ExplicationMax'
import { useAnalyse } from './useAnalyse'

/** Graphiques d'évolution par exercice (note 03). */
export function Analyse() {
  const {
    exercices,
    exerciceId,
    choisirExercice,
    metrique,
    choisirMetrique,
    periode,
    choisirPeriode,
    evolution,
    definition,
    points,
    premier,
    dernier,
    meilleur,
  } = useAnalyse()
  const [cadre, largeur] = useLargeur<HTMLDivElement>()
  // Développé couché et soulevé de terre : la charge est la barre seule, pas un lest.
  const barre = exercices.etat === 'pret' && exercices.valeur.find((e) => e.id === exerciceId)?.charge_externe
  const unite =
    (metrique === 'e1rm_lest_kg' || metrique === 'charge_max_kg') && barre
      ? 'kg à la barre'
      : definition.unite

  return (
    <section className={styles.analyse}>
      <div className={styles.filtres}>
        <Segments
          libelle="Exercice"
          options={
            exercices.etat === 'pret'
              ? exercices.valeur
                  .filter((e) => e.categorie === 'principal')
                  .map((e) => ({ id: e.id, libelle: e.nom }))
              : []
          }
          valeur={exerciceId}
          choisir={choisirExercice}
        />
        <Segments
          libelle="Métrique"
          options={METRIQUES.map((m) => ({ id: m.id, libelle: m.libelle }))}
          valeur={metrique}
          choisir={choisirMetrique}
        />
        <Segments
          libelle="Période"
          options={PERIODES.map((p) => ({ id: p.id, libelle: p.libelle }))}
          valeur={periode}
          choisir={choisirPeriode}
        />
      </div>

      <ExplicationMax exerciceId={exerciceId} />
      <div className={styles.tuiles}>
        <Tuile
          titre="Max estimé"
          valeur={dernier ? chargeSansUnite(dernier.valeur, barre) : '—'}
          detail={dernier ? `le ${dateCourte(dernier.date)}` : 'pas encore estimé'}
        />
        <Tuile
          titre="Record"
          valeur={meilleur ? chargeSansUnite(meilleur.valeur, barre) : '—'}
          detail={meilleur ? `le ${dateCourte(meilleur.date)}` : ''}
        />
        <Tuile
          titre="Progression"
          valeur={
            premier && dernier
              ? `${dernier.valeur >= premier.valeur ? '+' : ''}${nombre(dernier.valeur - premier.valeur)}`
              : '—'
          }
          detail={premier ? `depuis le ${dateCourte(premier.date)}` : ''}
        />
      </div>

      <div className={`${ui.carte} ${styles.graphique}`}>
        <p className={ui.etiquette}>
          {definition.libelle} · {unite}
        </p>
        {evolution.etat === 'erreur' && <p className={ui.erreur}>{evolution.message}</p>}
        {evolution.etat === 'pret' && points.length === 0 && (
          <p className={styles.vide}>
            Pas encore de données pour ce choix. Le 1RM demande une série courte et dure, notée en RPE, et une
            pesée.
          </p>
        )}
        <div ref={cadre}>
          {points.length > 0 && largeur > 0 && (
            <Courbe
              key={`${exerciceId}-${metrique}-${periode}`}
              points={points}
              largeur={largeur}
              hauteur={380}
              unite={unite}
            />
          )}
        </div>
      </div>
    </section>
  )
}

function Tuile({ titre, valeur, detail }: { titre: string; valeur: string; detail: string }) {
  return (
    <div className={`${ui.carte} ${styles.tuile}`}>
      <span className={ui.etiquette}>{titre}</span>
      <span className={ui.chiffre}>
        {valeur}
        {valeur !== '—' && <small> kg</small>}
      </span>
      <span className={styles.detail}>{detail}</span>
    </div>
  )
}

interface PropsSegments<T extends string | number> {
  libelle: string
  options: { id: T; libelle: string }[]
  valeur: T | null
  choisir: (valeur: T) => void
}

function Segments<T extends string | number>({ libelle, options, valeur, choisir }: PropsSegments<T>) {
  return (
    <div className={styles.segments} role="radiogroup" aria-label={libelle}>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={o.id === valeur}
          onClick={() => choisir(o.id)}
        >
          {o.libelle}
        </button>
      ))}
    </div>
  )
}
