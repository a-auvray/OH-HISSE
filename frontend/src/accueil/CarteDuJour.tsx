import { Link } from 'react-router'

import { charge, dateCourte, nombre, heuresRestantes } from '../commun/format'
import { echeance } from '../espaces/objectifs/useObjectifs'
import { SEANCE_DU_JOUR } from '../espaces/streetlifting/onglets'
import { TYPES_SEANCE } from '../espaces/streetlifting/types'
import styles from './CarteDuJour.module.css'
import type { DonneesBriefing } from './useBriefing'

const DANGER = { vert: 'Vert', rouge: 'Rouge', noir: 'Noir' } as const
const CONSEIL_MER = {
  vert: 'Baignade possible',
  rouge: 'Sortie déconseillée',
  noir: 'On reste à terre',
} as const

/**
 * Le centre de l'accueil, commun aux thèmes : d'abord la séance du jour (son type en couleur, sa charge en
 * grand), puis trois états qu'on lit à leur couleur sans lire les phrases. Chaque ligne mène à son espace.
 */
export function CarteDuJour({
  donnees,
  salut,
  className = '',
}: {
  donnees: DonneesBriefing | null
  salut: string
  className?: string
}) {
  const seance = donnees?.seance
  const premiere = seance?.propositions[0]
  const retards = seance?.a_rattraper?.length ?? 0
  const vie = donnees?.vie
  const mer = donnees?.mer
  const objectif =
    donnees?.objectifs.find((o) => o.principal && o.statut === 'en_cours') ??
    donnees?.objectifs.find((o) => o.statut === 'en_cours')
  const aPreciser = objectif?.progression?.depart_a_preciser ?? false
  const pourcentage =
    objectif?.progression && !aPreciser ? Math.round(objectif.progression.pourcentage) : null
  const type = seance?.type_seance ?? 'force'

  return (
    <section className={`${styles.carte} ${className}`} aria-label="Aujourd’hui">
      <div className={styles.interieur}>
        <p className={styles.salut}>{salut}</p>

        {seance?.bloc ? (
          <Link to={SEANCE_DU_JOUR} className={styles.seance} data-type={type}>
            <span className={styles.type}>
              {TYPES_SEANCE[type]} · séance {seance.bloc.numero} sur {seance.bloc.total}
              {seance.prevue_le && ` · ${dateCourte(seance.prevue_le)}`}
            </span>
            <h1 className={styles.titre}>{seance.nom}</h1>
            {premiere && (
              <span className={styles.charge}>
                {premiere.lest_kg == null
                  ? 'charge à choisir'
                  : charge(premiere.lest_kg, premiere.charge_externe)}
                <small>effort visé {nombre(premiere.rpe_cible)}/10</small>
              </span>
            )}
            <span className={styles.aller}>{retards > 0 && `${retards} à rattraper · `}Voir la séance →</span>
          </Link>
        ) : (
          <Link to="/streetlifting/saisie" className={styles.seance}>
            <h1 className={styles.titre}>Pas de séance prévue</h1>
            <span className={styles.aller}>Saisir une séance libre →</span>
          </Link>
        )}

        <ul className={styles.etats}>
          <li>
            <Link to="/vie-courante">
              <span
                className={styles.pastille}
                data-niveau={vie ? (vie.recuperation.recupere ? 'vert' : 'orange') : 'inconnu'}
              >
                {vie ? (vie.recuperation.recupere ? 'En forme' : 'Repos') : '—'}
              </span>
              <span className={styles.quoi}>Récupération</span>
              <b>
                {vie
                  ? vie.recuperation.recupere
                    ? 'complète'
                    : `encore ${heuresRestantes(vie.recuperation.restant_h)} h`
                  : '—'}
              </b>
            </Link>
          </li>
          <li>
            <Link to="/marine">
              <span className={styles.pastille} data-niveau={mer?.danger.niveau ?? 'inconnu'}>
                {mer ? DANGER[mer.danger.niveau] : '—'}
              </span>
              <span className={styles.quoi}>Mer</span>
              <b>{mer ? CONSEIL_MER[mer.danger.niveau] : 'indisponible'}</b>
            </Link>
          </li>
          <li>
            <Link to="/objectifs">
              <span className={styles.pastille} data-niveau="objectif">
                {pourcentage === null ? '—' : `${pourcentage} %`}
              </span>
              <span className={styles.quoi}>{objectif?.titre ?? 'Aucun objectif'}</span>
              <b>
                {!objectif
                  ? 'à fixer'
                  : aPreciser
                    ? 'indique ton max actuel'
                    : echeance(objectif.jours_restants)}
              </b>
            </Link>
          </li>
        </ul>
      </div>
    </section>
  )
}
