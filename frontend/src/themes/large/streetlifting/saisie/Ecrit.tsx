import { useLayoutEffect, useMemo, useRef } from 'react'
import { Link } from 'react-router'

import type { SeanceLue } from '../../../../api/types'
import { chargeSansUnite, dateLongue, kg, nombre } from '../../../../commun/format'
import type { Catalogue } from '../../../../espaces/streetlifting/catalogue'
import { SeanceReconnue } from '../../../../espaces/streetlifting/ChoixProgramme'
import { depuisSeance } from '../../../../espaces/streetlifting/formulaire'
import { SEANCE_DU_JOUR } from '../../../../espaces/streetlifting/onglets'
import { Pochoir } from '../../pieces/Pochoir'
import { compter, dejaEcrite, exosDe } from './ecriture'
import type { Taille } from './miseEnPage'
import { majuscule, nomCourt, pluriel } from './mots'
import { PhraseAuRepos } from './Phrase'
import styles from './Saisie.module.css'

/** La séance est enregistrée : elle se relit telle que le serveur l'a gardée, avec ce qu'elle apprend. */
export function Ecrit({
  seance,
  catalogue,
  poidsKg,
  taille,
  u,
}: {
  seance: SeanceLue
  catalogue: Catalogue
  poidsKg: number | null
  taille: Taille
  u: number
}) {
  const etat = useMemo(() => dejaEcrite(depuisSeance(seance)), [seance])
  const titre = useRef<HTMLHeadingElement>(null)
  useLayoutEffect(() => titre.current?.focus({ preventScroll: true }), [])
  const exos = exosDe(etat.formulaire, catalogue)
  const compte = compter(etat, exos, poidsKg)
  const impact = [...(seance.impact ?? [])].sort((a, b) => b.series_equivalentes - a.series_equivalentes)
  // Ce que prennent, en bas, les phrases et les liens ; le reste va au titre et aux exercices.
  const dits = 2 + Math.max(1, seance.records.length) + (impact.length > 8 ? 2 : impact.length > 0 ? 1 : 0)
  const libre = Math.max(150, taille.haut / u - 140 - dits * 35)
  const deux = exos.length > 3
  const rangs = Math.max(1, deux ? Math.ceil(exos.length / 2) : exos.length)
  const ligne = Math.min(76, (libre * 0.62) / rangs - 18)
  const titrage = Math.max(64, Math.min(230, libre - rangs * (ligne + 18)))
  const corps = Math.max(20, ligne * u)
  return (
    <section className={styles.ecrit}>
      <h2
        // Le clavier vient sur le titre : une Entrée de trop ne quitte pas ce qu'on vient d'apprendre.
        ref={titre}
        tabIndex={-1}
        style={{ fontSize: `${(titrage * u).toFixed(1)}px` }}
      >
        <Pochoir texte="C’est écrit." />
      </h2>
      <div className={styles.lignes} data-deux={deux || undefined}>
        {exos.map((exo) => (
          <PhraseAuRepos
            key={exo.cle}
            etat={etat}
            exo={exo}
            corps={corps}
            large={deux ? taille.large / 2 - 30 * u : taille.large}
          />
        ))}
      </div>
      <div className={styles.appris}>
        <p>
          {majuscule(dateLongue(seance.date))} : {pluriel(compte.series, 'série')}
          {compte.reps > 0 && `, ${pluriel(compte.reps, 'répétition')}`}
          {compte.kilos > 0 && !compte.sansPoids && `, ${nombre(compte.kilos)} kg hissés`}
        </p>
        <SeanceReconnue programme={seance.programme} />
        {seance.records.length > 0 ? (
          <ul>
            {seance.records.map((r) => {
              const exercice = catalogue.exercice(r.exercice_id)
              return (
                <li key={r.exercice_id}>
                  Max estimé {exercice ? nomCourt(exercice) : ''}{' '}
                  <b>{chargeSansUnite(r.e1rm_lest_kg, r.charge_externe)} kg</b>
                  {!r.charge_externe && `, soit ${kg(r.e1rm_total_kg, 1)} avec le poids du corps`}
                </li>
              )
            })}
          </ul>
        ) : (
          <p>Pas de max estimé : il faut une série courte et dure, avec son effort, et une pesée.</p>
        )}
        {impact.length > 0 && (
          <p>
            Muscles, en séries :{' '}
            {impact
              .map((m) => `${m.nom.toLowerCase()} ${nombre(Math.round(m.series_equivalentes * 10) / 10)}`)
              .join(', ')}
          </p>
        )}
      </div>
      <div className={styles.suite}>
        <Link className={styles.valider} to="/streetlifting">
          Voir le calendrier
        </Link>
        <Link className={styles.lien} to={SEANCE_DU_JOUR}>
          Séance suivante
        </Link>
        <Link className={styles.lien} to={`/streetlifting/saisie/${seance.id}`}>
          Corriger
        </Link>
      </div>
    </section>
  )
}
