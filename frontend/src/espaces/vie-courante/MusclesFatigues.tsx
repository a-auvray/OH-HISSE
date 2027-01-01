import { useState } from 'react'

import type { EtatDuJour } from '../../api/types'
import { bilanMuscles, type MuscleEnCours, regleMuscles } from './muscles'
import styles from './MusclesFatigues.module.css'

/**
 * La raison du chiffre de récupération, muscle par muscle : les trois plus longs, celui qui fixe le délai
 * en gras, et les prêts en un compte ; les autres à la demande. Le même dans tous les thèmes et variantes,
 * qui n'en changent que les couleurs (par leurs jetons).
 */
export function MusclesFatigues({
  recuperation,
  regle = true,
}: {
  recuperation: EtatDuJour['recuperation']
  /** La règle de lecture sous la liste ; faux là où la page la range avec ses raisons (`regleMuscles`). */
  regle?: boolean
}) {
  const [tout, setTout] = useState(false)
  const bilan = bilanMuscles(recuperation)
  if (!bilan) return null
  const { premiers, suivants, decisif, prets } = bilan
  if (premiers.length === 0) return <p className={styles.note}>Tous tes muscles sont prêts.</p>

  const montres = tout ? [...premiers, ...suivants].sort((a, b) => b.heures - a.heures) : premiers
  const explication = regle && regleMuscles(bilan)

  return (
    <div className={styles.muscles}>
      <ul aria-label="Muscles pas encore récupérés">
        {montres.map((m) => (
          <Ligne key={m.code} muscle={m} decisif={m === decisif} />
        ))}
      </ul>
      {(suivants.length > 0 || prets > 0) && (
        <div className={styles.compte}>
          {suivants.length > 0 && (
            <button
              type="button"
              className={styles.suite}
              aria-expanded={tout}
              onClick={() => setTout(!tout)}
            >
              {tout
                ? 'Garder les trois premiers'
                : `${suivants.length} autre${suivants.length > 1 ? 's' : ''} en cours`}
            </button>
          )}
          {prets > 0 && (
            <p className={styles.note}>
              {prets} {prets > 1 ? 'muscles prêts' : 'muscle prêt'}
            </p>
          )}
        </div>
      )}
      {explication && <p className={styles.note}>{explication}</p>}
    </div>
  )
}

function Ligne({ muscle, decisif }: { muscle: MuscleEnCours; decisif: boolean }) {
  return (
    <li data-niveau={muscle.niveau} data-decisif={decisif || undefined}>
      <span className={styles.nom}>{muscle.nom}</span>
      <span className={styles.jauge} aria-hidden="true">
        <span style={{ transform: `scaleX(${muscle.part})` }} />
      </span>
      <span className={styles.heures}>{muscle.heures} h</span>
    </li>
  )
}
