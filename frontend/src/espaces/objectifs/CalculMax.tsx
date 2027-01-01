import type { ObjectifLu } from '../../api/types'
import { charge, dateCourte } from '../../commun/format'

type Calcul = NonNullable<ObjectifLu['calcul']>

const moyenne = (mesures: Calcul['niveau_mesures']) =>
  Math.round((mesures.reduce((somme, m) => somme + m.max_kg, 0) / mesures.length) * 10) / 10

/**
 * Trois chiffres parlent du même max : celui de l'Analyse, celui de la progression, et le niveau qui sert à
 * revoir la cible. Ce détail dit d'où vient chacun. Commun à tous les thèmes.
 */
export function CalculMax({ objectif }: { objectif: ObjectifLu }) {
  if (!objectif.calcul) return null
  return (
    <details className="calcul-max">
      <summary>D’où viennent ces chiffres</summary>
      <DetailDuCalcul objectif={objectif} />
    </details>
  )
}

/** Le même détail, sans son dépli : celui qui l'appelle a le sien. */
export function DetailDuCalcul({ objectif }: { objectif: ObjectifLu }) {
  const { calcul, progression } = objectif
  if (!calcul) return null
  const kg = (v: number) => charge(v, objectif.charge_externe)
  const mesure = (m: Calcul['meilleure']) => `${kg(m.max_kg)} le ${dateCourte(m.date)}`

  return (
    <>
      <ul>
        <li>
          <strong>{kg(calcul.meilleure.max_kg)}</strong> : le max estimé de l’onglet Analyse. Ta séance du{' '}
          {dateCourte(calcul.meilleure.date)} est la meilleure des quatre dernières semaines. Le calcul série
          par série est dans l’Analyse.
        </li>
        {progression && progression.e1rm_lest_kg !== calcul.meilleure.max_kg && (
          <li>
            <strong>{kg(progression.e1rm_lest_kg)}</strong> : le chiffre de cet objectif, mesuré le{' '}
            {dateCourte(progression.le)} par le même calcul
            {calcul.compte_depuis
              ? `, mais seules comptent les séances faites depuis le ${dateCourte(calcul.compte_depuis)}, le jour où tu as indiqué ton max.`
              : '.'}
          </li>
        )}
        {calcul.niveau_kg !== null && (
          <li>
            <strong>{kg(calcul.niveau_kg)}</strong> : ton niveau actuel, qui sert à revoir la cible.{' '}
            {calcul.niveau_mesures.length > 1 && 'Il part de la moyenne de tes dernières mesures : '}
            {calcul.niveau_mesures.length === 1 && 'Il part de ta dernière mesure : '}
            {calcul.niveau_mesures.map(mesure).join(', ')}
            {calcul.niveau_mesures.length > 1 && `, soit ${kg(moyenne(calcul.niveau_mesures))}`}
            {calcul.niveau_mesures.length > 0 && '. '}
            {calcul.niveau_plafond &&
              `Ton cluster du ${dateCourte(calcul.niveau_plafond.date)}, fait à fond, le limite à ${kg(calcul.niveau_plafond.max_kg)} : avec des pauses on fait au moins aussi bien que d’une traite, donc ton max du jour ne dépassait pas ce chiffre. `}
            {!objectif.charge_externe &&
              'Le poids retiré est celui d’aujourd’hui, d’où parfois un ou deux dixièmes d’écart.'}
          </li>
        )}
      </ul>
      <p>Ce sont des estimations. Seul un essai réel à une répétition mesure ton max.</p>
    </>
  )
}
