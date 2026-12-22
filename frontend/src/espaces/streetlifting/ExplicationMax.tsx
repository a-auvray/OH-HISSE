import { api } from '../../api/client'
import { messageErreur } from '../../api/types'
import { dateCourte, nombre } from '../../commun/format'
import { exiger, useDonnees } from '../../commun/useDonnees'

const SEANCES_POUR_SE_FIER = 3

/**
 * Comment le max estimé est calculé, avec les nombres de la série retenue : commun à tous les thèmes.
 * Au lest, le poids du corps fait partie de la charge soulevée ; à la barre, il ne compte pas.
 */
export function ExplicationMax({ exerciceId }: { exerciceId: number | null }) {
  const [etat] = useDonnees(
    async () =>
      exerciceId === null
        ? null
        : exiger(
            await api.GET('/api/streetlifting/max/{exercice_id}', {
              params: { path: { exercice_id: exerciceId } },
            }),
            (e) => messageErreur(e),
          ),
    [exerciceId],
  )
  if (etat.etat !== 'pret') return null
  const m = etat.valeur
  if (!m) {
    return (
      <p className="explication-max">
        Pas encore de max estimé : il faut une série de 10 répétitions au plus, réserve comprise, notée avec
        un effort d’au moins 7 sur 10{' (et une pesée pour les exercices au lest)'}.
      </p>
    )
  }

  const affiche = (v: number) =>
    m.charge_externe ? `${nombre(v)} kg` : `${v >= 0 ? '+' : ''}${nombre(v)} kg`

  if ('effort_max' in m) {
    return (
      <section className="explication-max" aria-label="Pas de max fiable">
        <p>
          <strong>Pas de max fiable</strong> : tes séries sont trop longues ou trop loin de l’échec pour
          deviner ton max sans se tromper de beaucoup.
        </p>
        <dl className="explication-max-reel" aria-label="Réellement soulevé">
          <div>
            <dt>Le plus lourd soulevé</dt>
            <dd>
              {affiche(m.reel_kg)} × {m.reel_reps}, le {dateCourte(m.reel_date)}
            </dd>
          </div>
        </dl>
        <p>
          Une série compte à partir d’un effort de {nombre(m.rpe_min)}/10, si répétitions faites + répétitions
          en réserve ne dépassent pas {m.effort_max}
          {m.charge_externe ? '' : ', et si tu t’es pesé'}. En attendant, les charges proposées partent de ce
          que tu as vraiment soulevé.
        </p>
      </section>
    )
  }

  // Une réponse qui n'a pas la forme attendue (serveur plus ancien) n'affiche rien plutôt que des « NaN ».
  if (typeof m.max_kg !== 'number') return null
  const unite = m.charge_externe ? 'à la barre' : 'de lest'
  const reserve =
    m.en_reserve === 0 ? 'tu étais à ta limite' : `il t’en restait ${nombre(m.en_reserve)} environ`

  return (
    <section className="explication-max" aria-label="Calcul du max estimé">
      <p>
        <strong>
          Max estimé : {affiche(m.max_kg)} {unite}
        </strong>
        , sans doute entre {affiche(m.bas_kg)} et {affiche(m.haut_kg)} · fiabilité {m.fiabilite}
      </p>
      {m.seances_mesurees < SEANCES_POUR_SE_FIER && (
        <p>
          <strong>Estimation provisoire :</strong> elle repose sur {m.seances_mesurees} séance
          {m.seances_mesurees > 1 ? 's' : ''}. C’est un calcul, pas un max réussi.
        </p>
      )}
      <dl className="explication-max-reel" aria-label="Réellement soulevé">
        <div>
          <dt>Le plus lourd soulevé</dt>
          <dd>
            {affiche(m.reel_kg)} × {m.reel_reps}, le {dateCourte(m.reel_date)}
          </dd>
        </div>
        <div>
          <dt>Max réel (1 répétition)</dt>
          <dd>{m.single_kg == null ? 'jamais essayé' : affiche(m.single_kg)}</dd>
        </div>
      </dl>
      <details>
        <summary>Comment ce chiffre est calculé</summary>
        <ol>
          <li>
            Série retenue, le {dateCourte(m.date)} : {m.reps} répétition{m.reps > 1 ? 's' : ''} à{' '}
            {affiche(m.lest_kg)}, effort {nombre(m.rpe)}/10 ({reserve}).
          </li>
          <li>
            {m.charge_externe
              ? `Charge soulevée : ${nombre(m.charge_soulevee_kg)} kg sur la barre. Ton poids ne compte pas.`
              : `Charge soulevée : ${nombre(m.poids_du_corps_kg ?? 0)} kg (toi) + ${nombre(m.lest_kg)} kg (lest) = ${nombre(m.charge_soulevee_kg)} kg.`}
          </li>
          <li>
            {m.reps} faite{m.reps > 1 ? 's' : ''} + {nombre(m.en_reserve)} en réserve = {nombre(m.effort)}{' '}
            répétition{m.effort > 1 ? 's' : ''} possible{m.effort > 1 ? 's' : ''}, soit{' '}
            {nombre(m.pourcentage)} % de ton max.
          </li>
          <li>
            {nombre(m.charge_soulevee_kg)} kg ÷ {nombre(m.pourcentage)} % = {nombre(m.total_kg)} kg
            {m.charge_externe
              ? ' à la barre.'
              : ` au total, soit ${affiche(m.max_kg)} une fois ton poids retiré.`}
          </li>
        </ol>
        <p>
          La série retenue est la plus lourde de la séance (la première à ce poids) ; le max affiché est le
          meilleur des quatre dernières semaines. La fourchette suppose un ressenti faux d’une répétition,
          dans un sens ou dans l’autre.
        </p>
        <p>
          {m.courbe === 'developpe'
            ? 'Pourcentages propres au développé couché : méta-analyse de Nuzzo et al., 2023 (Sports Medicine).'
            : 'Pourcentages : table RPE de Tuchscherer, un outil d’entraîneurs que des études ne valident pas exercice par exercice.'}{' '}
          Le ressenti est plus juste près de l’échec et sur des séries courtes (Halperin et al., 2022 ;
          Zourdos et al., 2021).
          {m.sous_estime &&
            ' Au soulevé de terre, les formules de ce genre sous-estiment souvent le vrai max (LeSuer et al., 1997).'}
        </p>
        <p>Seul un essai réel à une répétition mesure vraiment ton max.</p>
      </details>
    </section>
  )
}
