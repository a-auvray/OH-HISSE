import { Link, useNavigate } from 'react-router'

import { charge, kg, nombre } from '../../../commun/format'
import { cransDuBloc, TYPES_BLOC } from '../../../espaces/streetlifting/chronologie'
import { enSeries } from '../../../espaces/streetlifting/execution'
import { PeseeRapide } from '../../../espaces/streetlifting/PeseeRapide'
import { useSeanceDuJour } from '../../../espaces/streetlifting/useSeanceDuJour'
import { Panneau } from '../../Panneau'
import { chaleurDeLaBande, couleurDeRevenu } from '../modele'
import styles from './SeanceDuJour.module.css'
import { MonteeEnCharge } from '../../../espaces/streetlifting/MonteeEnCharge'
import { RenfoPrevu } from '../../../espaces/streetlifting/RenfoPrevu'

/**
 * La séance du jour comme une pièce d'essai : une plaque d'acier dont les bandes
 * polies (une par séance du bloc) prennent les couleurs de revenu de la friction,
 * puis une plaque par exercice avec sa charge gravée.
 */
export function SeanceDuJourMatiere() {
  const { donnees, recharger } = useSeanceDuJour()
  const naviguer = useNavigate()

  if (donnees.etat === 'chargement') return <p className={styles.attente}>Calcul de la séance…</p>
  if (donnees.etat === 'erreur') return <p className={styles.erreur}>{donnees.message}</p>

  const seance = donnees.valeur
  const { bloc } = seance
  const rpe = seance.propositions[0]?.rpe_cible ?? 8

  if (!bloc) {
    return (
      <section className={styles.vide}>
        <h2>Pas de bloc en cours.</h2>
        <p>{seance.message}</p>
        <div className={styles.actions}>
          <Link className={styles.principal} to="/objectifs/blocs">
            Importer un bloc
          </Link>
          <Link className={styles.lien} to="/streetlifting/saisie">
            Saisir une séance libre
          </Link>
        </div>
      </section>
    )
  }
  const crans = cransDuBloc(bloc.numero, bloc.total)

  return (
    <section className={styles.page}>
      <header className={styles.acier}>
        <div className={styles.titres}>
          <p className={styles.type}>
            {TYPES_BLOC[bloc.type]} · {bloc.nom}
          </p>
          <h2 className={styles.nom}>{seance.nom}</h2>
        </div>
        <div
          className={styles.bandes}
          role="progressbar"
          aria-label="Avancement du bloc"
          aria-valuemin={1}
          aria-valuemax={bloc.total}
          aria-valuenow={bloc.numero}
          aria-valuetext={`Séance ${bloc.numero} sur ${bloc.total}`}
        >
          <ol>
            {crans.map((etat, i) => (
              <li
                key={i}
                data-etat={etat}
                style={
                  etat !== 'a-venir'
                    ? { ['--revenu' as string]: couleurDeRevenu(chaleurDeLaBande(rpe, i, crans.length)) }
                    : undefined
                }
              />
            ))}
          </ol>
          <span>
            Séance {bloc.numero} / {bloc.total}
          </span>
        </div>
        {seance.poids && (
          <p className={styles.poids}>
            <span>Poids du corps</span>
            <strong>{kg(seance.poids.kg, 1)}</strong>
            {!seance.poids.a_jour && <em>pesée à refaire</em>}
          </p>
        )}
      </header>

      {(!seance.poids || !seance.poids.a_jour) && (
        <PeseeRapide
          apresPesee={recharger}
          raison={
            seance.poids
              ? 'Ta dernière pesée date de plus de trois semaines.'
              : 'Sans ton poids, les charges ne peuvent pas être calculées.'
          }
        />
      )}

      {seance.forme && seance.forme.consignes.length > 0 && (
        <aside className={styles.forme} role="note">
          <p className={styles.etiquette}>Forme du jour</p>
          <ul>
            {seance.forme.consignes.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          <Link to="/vie-courante" className={styles.lien}>
            Voir ma récupération →
          </Link>
        </aside>
      )}

      <MonteeEnCharge paliers={seance.echauffement} />

      <ol className={styles.plaques}>
        {seance.propositions.map((p, i) => (
          <li key={`${p.exercice_id}-${i}`} className={styles.plaque}>
            <div className={styles.corps}>
              <span className={styles.rang} aria-hidden="true">
                {i + 1}
              </span>
              <div className={styles.programme}>
                <h3>{p.exercice}</h3>
                <p>
                  {enSeries(p)} · RPE {nombre(p.rpe_cible)}
                </p>
                <ul className={styles.cases} aria-label={`${p.series} séries à faire`}>
                  {Array.from({ length: p.series }, (_, s) => (
                    <li key={s} />
                  ))}
                </ul>
              </div>
              <p className={styles.charge}>
                {p.lest_kg === null ? (
                  <span className={styles.aChoisir}>À choisir</span>
                ) : (
                  charge(p.lest_kg, p.charge_externe)
                )}
              </p>
            </div>
            {p.justifications.length > 0 && (
              <div className={styles.marge}>
                <Panneau
                  id="streetlifting-pourquoi"
                  titre="Pourquoi cette charge"
                  resume={`${p.justifications.length} raison${p.justifications.length > 1 ? 's' : ''}`}
                >
                  <ul className={styles.raisons}>
                    {p.justifications.map((j) => (
                      <li key={j}>{j}</li>
                    ))}
                  </ul>
                </Panneau>
              </div>
            )}
          </li>
        ))}
      </ol>

      <RenfoPrevu renfo={seance.renfo} />

      <div className={styles.lancer}>
        <button
          type="button"
          className={styles.principal}
          onClick={() => naviguer('/streetlifting/saisie', { state: { seanceDuJour: seance } })}
        >
          Commencer la séance →
        </button>
      </div>
    </section>
  )
}
