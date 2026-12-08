import type { components } from '../api/schema'
import styles from './Classements.module.css'

export type MonCalcul = components['schemas']['Calcul']

const nombre = (valeur: number, decimales = 2) =>
  valeur.toLocaleString('fr-FR', { maximumFractionDigits: decimales })

/** Mon score, refait sous mes yeux. Il contient mon poids : le serveur ne l'envoie qu'à moi. */
export function Calcul({ calcul, force }: { calcul: MonCalcul; force: number | null }) {
  const complement = nombre(1 - calcul.exposant)
  const comptes = calcul.mouvements.filter((m) => m.compte)

  return (
    <section className={styles.carte} aria-label="Mon calcul">
      <h2>Mon calcul de force</h2>
      {calcul.mouvements.length === 0 && (
        <p className={styles.doux}>
          Rien à compter cette saison : il faut une série de traction lestée, de dips lestés, de développé
          couché ou de soulevé de terre, et une pesée.
        </p>
      )}
      <ul className={styles.calcul}>
        {calcul.mouvements.map((m) => (
          <li key={m.nom}>
            <strong>
              {m.nom} : {nombre(m.points, 1)} points{m.compte ? '' : ' (non compté)'}
            </strong>
            <br />
            <span className={styles.doux}>
              100 × ({nombre(m.charge_kg)} kg ÷ {nombre(m.poids_kg)}
              <sup>{nombre(calcul.exposant)}</sup>) ÷ ({nombre(m.seuil_elite, 3)} ×{' '}
              {nombre(calcul.poids_reference_kg)}
              <sup>{complement}</sup>)
            </span>
          </li>
        ))}
      </ul>
      {force !== null && comptes.length > 0 && (
        <p>
          Score : {comptes.map((m) => nombre(m.points, 1)).join(' + ')} = <strong>{nombre(force, 1)}</strong>
        </p>
      )}
      <p className={styles.doux}>
        {calcul.seances < calcul.seances_minimum
          ? `Progression : à partir de ${calcul.seances_minimum} séances mesurées dans la saison (tu en as ${calcul.seances}).`
          : calcul.base !== null
            ? `Progression : par rapport à ${nombre(calcul.base, 1)} points, ton mieux des 3 mois avant la saison sur les mêmes mouvements, ou à défaut ta première séance de la saison.`
            : 'Progression : pas encore de point de comparaison.'}
      </p>
      <p className={styles.doux}>
        La charge est le lest (tractions, dips) ou la barre, réellement soulevée (jamais estimée). L’exposant{' '}
        {nombre(calcul.exposant)} corrige le poids du corps (Jaric, 2002, sur la normalisation de la force).
        L’appliquer au lest, les seuils et le poids de référence sont des choix de jeu, pas des normes. 100
        points = seuil Élite au poids de référence ; les {calcul.mouvements_comptes} meilleurs mouvements
        s’additionnent.
      </p>
    </section>
  )
}
