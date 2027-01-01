import { motion } from 'motion/react'
import { Link, useNavigate } from 'react-router'

import { kg, nombre } from '../../../commun/format'
import { cransDuBloc, TYPES_BLOC } from '../../../espaces/streetlifting/chronologie'
import { Consignes } from '../../../espaces/streetlifting/Consignes'
import { EtiquetteMethode } from '../../../espaces/streetlifting/EtiquetteMethode'
import { enSeries } from '../../../espaces/streetlifting/execution'
import { PeseeRapide } from '../../../espaces/streetlifting/PeseeRapide'
import { RaisonsDeCharge } from '../../../espaces/streetlifting/SeanceDuJourRaisons'
import { TYPES_SEANCE } from '../../../espaces/streetlifting/types'
import { useSeanceDuJour } from '../../../espaces/streetlifting/useSeanceDuJour'
import { Compteur } from '../Compteur'
import styles from './SeanceDuJour.module.css'
import { MonteeEnCharge } from '../../../espaces/streetlifting/MonteeEnCharge'
import { RenfoPrevu } from '../../../espaces/streetlifting/RenfoPrevu'

const EXPO = [0.16, 1, 0.3, 1] as const

/**
 * La séance du jour comme une feuille de séance : un exercice par ligne, les
 * séries à cocher, la charge en grand, les raisons de l'auto-régulation en marge.
 */
export function SeanceDuJourPapier() {
  const { donnees, recharger } = useSeanceDuJour()
  const naviguer = useNavigate()

  if (donnees.etat === 'chargement') return <p className={styles.attente}>Calcul de la séance…</p>
  if (donnees.etat === 'erreur') return <p className={styles.erreur}>{donnees.message}</p>

  const seance = donnees.valeur
  const { bloc } = seance

  if (!bloc) {
    return (
      <section className={styles.vide}>
        <h2>Pas de bloc en cours.</h2>
        <p>{seance.message}</p>
        <div className={styles.actions}>
          <Link className={styles.tampon} to="/objectifs/blocs">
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
      <header className={styles.entete}>
        <p className={styles.bloc}>
          <span className={styles.type}>
            {seance.type_seance ? TYPES_SEANCE[seance.type_seance] : TYPES_BLOC[bloc.type]}
          </span>{' '}
          {bloc.nom}
        </p>
        <div
          className={styles.avancement}
          role="progressbar"
          aria-label="Avancement du bloc"
          aria-valuemin={1}
          aria-valuemax={bloc.total}
          aria-valuenow={bloc.numero}
          aria-valuetext={`Séance ${bloc.numero} sur ${bloc.total}`}
        >
          <span className={styles.etiquette}>
            Séance {bloc.numero} / {bloc.total}
          </span>
          <ol style={{ gridTemplateColumns: `repeat(${crans.length}, 1fr)` }}>
            {crans.map((etat, i) => (
              <li key={i} data-etat={etat} style={{ ['--r' as string]: i }} />
            ))}
          </ol>
        </div>
        {seance.poids && (
          <p className={styles.poids}>
            <span className={styles.etiquette}>Poids du corps</span>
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

      <h2 className={styles.nom}>{seance.nom}</h2>
      {seance.consigne && (
        <details className={styles.consigne}>
          <summary>Consigne du programme</summary>
          <p>{seance.consigne}</p>
        </details>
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

      <MonteeEnCharge paliers={seance.echauffement} test={seance.type_seance === 'test'} />

      <ol className={styles.exercices}>
        {seance.propositions.map((p, i) => (
          <motion.li
            key={`${p.exercice_id}-${i}`}
            className={styles.ligne}
            initial={{ opacity: 0, x: -28 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.7, delay: 0.1 + i * 0.09, ease: EXPO }}
          >
            <span className={styles.rang} aria-hidden="true">
              {i + 1}
            </span>
            <div className={styles.programme}>
              <h3>
                {p.exercice} <EtiquetteMethode methode={p.methode} />
              </h3>
              <p>
                {enSeries(p)} <span>· RPE {nombre(p.rpe_cible)}</span>
              </p>
              <Consignes ligne={p} />
              <ul className={styles.cases} aria-label={`${p.series} séries à faire`}>
                {Array.from({ length: p.series }, (_, s) => (
                  <li key={s} />
                ))}
              </ul>
            </div>
            <p className={styles.charge}>
              {p.lest_kg === null ? (
                <span className={styles.aChoisir}>À choisir</span>
              ) : p.lest_kg === 0 && !p.charge_externe ? (
                'PDC'
              ) : (
                <>
                  {p.charge_externe ? '' : '+'}
                  <Compteur valeur={p.lest_kg} decimales={2} />
                  <small>kg</small>
                </>
              )}
            </p>
            {p.justifications.length > 0 && (
              <div className={styles.marge}>
                <RaisonsDeCharge
                  exercice={p.exercice}
                  raisons={p.justifications}
                  className={styles.raisons}
                />
              </div>
            )}
          </motion.li>
        ))}
      </ol>

      <RenfoPrevu renfo={seance.renfo} />

      <div className={styles.lancer}>
        <button
          type="button"
          className={styles.tampon}
          onClick={() => naviguer('/streetlifting/saisie', { state: { seanceDuJour: seance } })}
        >
          Commencer la séance →
        </button>
      </div>
    </section>
  )
}
