import { api } from '../../api/client'
import type { components } from '../../api/schema'
import { messageErreur } from '../../api/types'
import { dateCourte, nombre } from '../../commun/format'
import { exiger, useDonnees } from '../../commun/useDonnees'

import { EtiquetteMethode } from './EtiquetteMethode'

const SEANCES_POUR_SE_FIER = 3

type SerieDuMax = components['schemas']['SerieDuMax']
type Reel = components['schemas']['SansMax'] | components['schemas']['MaxExplique']

/** Les séries identiques tiennent sur une ligne : « 2 séries de 5 répétitions… ». */
function regrouper(series: readonly SerieDuMax[]) {
  const lignes: { serie: SerieDuMax; fois: number }[] = []
  for (const serie of series) {
    const meme = lignes.find(
      ({ serie: s }) => s.reps === serie.reps && s.lest_kg === serie.lest_kg && s.rpe === serie.rpe,
    )
    if (meme) meme.fois += 1
    else lignes.push({ serie, fois: 1 })
  }
  return lignes
}

/** Le plus lourd vraiment soulevé, le cluster à part : ses pauses le rendent plus facile à charge égale. */
function PlusLourd({ reel: m, affiche }: { reel: Reel; affiche: (v: number) => string }) {
  return (
    <>
      <div>
        <dt>
          Le plus lourd {m.reel_methode ? 'soulevé' : 'en série classique'}{' '}
          <EtiquetteMethode methode={m.reel_methode} />
        </dt>
        <dd>
          {affiche(m.reel_kg)} × {m.reel_reps}, le {dateCourte(m.reel_date)}
        </dd>
      </div>
      {m.reel_coupee && (
        <div>
          <dt>
            À part <EtiquetteMethode methode={m.reel_coupee.methode} />
          </dt>
          <dd>
            {affiche(m.reel_coupee.charge_kg)} × {m.reel_coupee.reps}, le {dateCourte(m.reel_coupee.date)}
          </dd>
        </div>
      )}
    </>
  )
}

/**
 * Comment le max estimé est calculé, série par série : commun à tous les thèmes.
 * Au lest, le poids du corps fait partie de la charge soulevée ; à la barre, il ne compte pas.
 */
export function ExplicationMax({
  exerciceId,
  deplie,
}: {
  exerciceId: number | null
  /** Le calcul est déjà ouvert quand on vient de le demander. */
  deplie?: boolean
}) {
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
          <PlusLourd reel={m} affiche={affiche} />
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
  if (typeof m.max_kg !== 'number' || !Array.isArray(m.series)) return null
  const unite = m.charge_externe ? 'à la barre' : 'de lest'
  const lignes = regrouper(m.series)

  return (
    <section className="explication-max" aria-label="Calcul du max estimé">
      <p>
        <strong>
          {m.mesure ? 'Max mesuré' : 'Max estimé'} : {affiche(m.max_kg)} {unite}
        </strong>
        {m.mesure
          ? ', une répétition à ta limite'
          : `, sans doute entre ${affiche(m.bas_kg)} et ${affiche(m.haut_kg)} · fiabilité ${m.fiabilite}`}
      </p>
      {!m.mesure && m.seances_mesurees < SEANCES_POUR_SE_FIER && (
        <p>
          <strong>Estimation provisoire :</strong> elle repose sur {m.seances_mesurees} séance
          {m.seances_mesurees > 1 ? 's' : ''}. C’est un calcul, pas un max réussi.
        </p>
      )}
      <dl className="explication-max-reel" aria-label="Réellement soulevé">
        <PlusLourd reel={m} affiche={affiche} />
        <div>
          <dt>Max réel (1 répétition)</dt>
          <dd>{m.single_kg == null ? 'jamais essayé' : affiche(m.single_kg)}</dd>
        </div>
      </dl>
      <details open={deplie}>
        <summary>Comment ce chiffre est calculé</summary>
        <p>
          Séance du {dateCourte(m.date)} :{' '}
          {m.charge_externe
            ? 'seule la barre compte, pas ton poids.'
            : `ton poids (${nombre(m.poids_du_corps_kg ?? 0)} kg) compte dans la charge.`}
        </p>
        <ol>
          {lignes.map(({ serie: s, fois }) => (
            <li key={`${s.reps}-${s.lest_kg}-${s.rpe}`}>
              {fois > 1 ? `${fois} séries de ` : ''}
              {s.reps} répétition{s.reps > 1 ? 's' : ''} à {affiche(s.lest_kg)}, effort {nombre(s.rpe)}/10 :{' '}
              {s.reps} faite{s.reps > 1 ? 's' : ''} + {nombre(s.en_reserve)} en réserve = {nombre(s.effort)}{' '}
              possible{s.effort > 1 ? 's' : ''}, soit {nombre(s.pourcentage)} % de ton max.{' '}
              {nombre(s.charge_soulevee_kg)} kg ÷ {nombre(s.pourcentage)} % = {nombre(s.total_kg)} kg
              {m.charge_externe ? '.' : `, soit ${affiche(s.max_kg)} une fois ton poids retiré.`}
            </li>
          ))}
        </ol>
        <p>
          {m.mesure
            ? 'Une répétition à la limite mesure ton max : les autres séries ne comptent pas.'
            : m.series.length > 1
              ? `Le max de la séance est la moyenne de ces ${m.series.length} séries : ${affiche(m.max_kg)}.`
              : 'C’est la seule série de la séance qui mesure un max.'}{' '}
          Le max affiché est le meilleur des quatre dernières semaines.
          {!m.mesure &&
            ' La fourchette suppose un ressenti faux d’une répétition, dans un sens ou dans l’autre.'}
        </p>
        <p>
          Seules les séries classiques (répétitions enchaînées) entrent dans ce calcul. Un cluster n’y compte
          pas : ses pauses rendent les répétitions plus faciles, et le max serait trop haut.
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
        {!m.mesure && <p>Seul un essai réel à une répétition mesure vraiment ton max.</p>}
      </details>
    </section>
  )
}
