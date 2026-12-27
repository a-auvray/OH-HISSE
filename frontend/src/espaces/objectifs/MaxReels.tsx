import { api } from '../../api/client'
import type { components } from '../../api/schema'
import { messageErreur } from '../../api/types'
import { charge, dateLongue, nombre } from '../../commun/format'
import { exiger, useDonnees } from '../../commun/useDonnees'
import { EtiquetteMethode } from '../streetlifting/EtiquetteMethode'
import ui from '../streetlifting/ui.module.css'
import styles from './MaxReels.module.css'

type MaxReel = components['schemas']['MaxReel']
type ChargeSoulevee = components['schemas']['ChargeSoulevee']

const programme = (c: ChargeSoulevee) => c.bloc ?? 'Hors programme'
const rpe = (c: ChargeSoulevee) => (c.rpe === null ? '' : ` à RPE ${nombre(c.rpe)}`)

/** Les max vraiment faits, sur une répétition. Commun à tous les thèmes ; aucune estimation n'y entre. */
export function MaxReels() {
  const [mouvements] = useDonnees(
    async () => exiger(await api.GET('/api/streetlifting/max-reels'), (e) => messageErreur(e)),
    [],
  )

  return (
    <section className={styles.page} aria-label="Mes max réels">
      <header>
        <h1 className={ui.titre}>Mes max réels</h1>
        <p className={styles.explication}>
          Seulement ce que tu as vraiment soulevé, sur une seule répétition. Les max estimés, eux, sont dans
          l’onglet Analyse du Streetlifting.
        </p>
        <p className={styles.explication}>
          « Série classique » veut dire répétitions enchaînées. Un <strong>cluster</strong> a des petites
          pauses entre les répétitions : à charge égale, c’est plus facile. Il est donc montré à part, avec
          son étiquette, et ne compte ni comme max réel, ni dans le max estimé.
        </p>
      </header>

      {mouvements.etat === 'chargement' && <p role="status">Lecture de tes séances…</p>}
      {mouvements.etat === 'erreur' && (
        <p className={ui.erreur} role="alert">
          {mouvements.message}
        </p>
      )}
      {mouvements.etat === 'pret' && mouvements.valeur.length === 0 && (
        <p className={styles.explication}>Aucune séance enregistrée pour l’instant.</p>
      )}
      {mouvements.etat === 'pret' && mouvements.valeur.length > 0 && (
        <div className={styles.liste}>
          {mouvements.valeur.map((m) => (
            <Mouvement key={m.exercice_id} mouvement={m} />
          ))}
        </div>
      )}
    </section>
  )
}

function Mouvement({ mouvement: m }: { mouvement: MaxReel }) {
  return (
    <article
      className={`${ui.carte} ${styles.plaque}`}
      data-grave={m.actuel ? 'oui' : 'non'}
      aria-label={m.exercice}
    >
      <h2 className={ui.etiquette}>{m.exercice}</h2>
      {m.actuel ? (
        <>
          <p className={`${ui.chiffre} ${styles.valeur}`}>{charge(m.actuel.charge_kg, m.charge_externe)}</p>
          <dl className={styles.faits}>
            <div>
              <dt>Date</dt>
              <dd>{dateLongue(m.actuel.date)}</dd>
            </div>
            <div>
              <dt>Programme</dt>
              <dd>{programme(m.actuel)}</dd>
            </div>
            {m.actuel.rpe !== null && (
              <div>
                <dt>Ressenti</dt>
                <dd>RPE {nombre(m.actuel.rpe)}</dd>
              </div>
            )}
          </dl>
        </>
      ) : (
        <p className={styles.aucun}>Pas encore de max réel : aucune répétition unique enregistrée.</p>
      )}

      {m.plus_lourde && (
        <p className={styles.detail}>
          {m.actuel ? 'Plus lourd, mais en série classique' : 'Le plus lourd en série classique'} :{' '}
          <strong>
            {charge(m.plus_lourde.charge_kg, m.charge_externe)} × {m.plus_lourde.reps}
          </strong>
          {rpe(m.plus_lourde)}, {dateLongue(m.plus_lourde.date)}. {programme(m.plus_lourde)}.
        </p>
      )}

      {m.plus_lourde_coupee && (
        <p className={styles.detail}>
          <EtiquetteMethode methode={m.plus_lourde_coupee.methode} />{' '}
          <strong>
            {charge(m.plus_lourde_coupee.charge_kg, m.charge_externe)} × {m.plus_lourde_coupee.reps}
          </strong>
          {rpe(m.plus_lourde_coupee)}, {dateLongue(m.plus_lourde_coupee.date)}.{' '}
          {programme(m.plus_lourde_coupee)}. Plus lourd, mais les répétitions n’ont pas été enchaînées.
        </p>
      )}

      {m.precedents.length > 0 && (
        <table className={styles.precedents}>
          <caption>Max précédents</caption>
          <thead>
            <tr>
              <th scope="col">Charge</th>
              <th scope="col">Date</th>
              <th scope="col">Programme</th>
            </tr>
          </thead>
          <tbody>
            {m.precedents.map((p) => (
              <tr key={p.seance_id}>
                <td>{charge(p.charge_kg, m.charge_externe)}</td>
                <td>{dateLongue(p.date)}</td>
                <td>{programme(p)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </article>
  )
}
