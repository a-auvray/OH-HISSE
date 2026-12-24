import { useState } from 'react'

import type { EtatDuJour } from '../../api/types'
import { bilanMuscles, type MuscleEnCours } from './muscles'
import styles from './MusclesFatigues.module.css'

/**
 * La raison du chiffre de récupération, muscle par muscle : ceux qui ont encore besoin de temps, celui
 * qui fixe le délai en gras, les autres en une ligne. Le même dans tous les thèmes et variantes, qui
 * n'en changent que les couleurs (par leurs jetons).
 */
export function MusclesFatigues({ recuperation }: { recuperation: EtatDuJour['recuperation'] }) {
  const [tout, setTout] = useState(false)
  const bilan = bilanMuscles(recuperation)
  if (!bilan) return null
  const { premiers, suivants, decisif, prets } = bilan
  if (premiers.length === 0) return <p className={styles.note}>Tous tes muscles sont prêts.</p>

  const montres = tout ? [...premiers, ...suivants].sort((a, b) => b.heures - a.heures) : premiers
  const seuils = [...premiers, ...suivants].some((m) => m.niveau !== 'bientot')

  return (
    <div className={styles.muscles}>
      <ul aria-label="Muscles pas encore récupérés">
        {montres.map((m) => (
          <Ligne key={m.code} muscle={m} decisif={m === decisif} />
        ))}
      </ul>
      {suivants.length > 0 && (
        <button type="button" className={styles.suite} aria-expanded={tout} onClick={() => setTout(!tout)}>
          {tout ? 'Réduire' : `et ${suivants.length} autre${suivants.length > 1 ? 's' : ''}`}
        </button>
      )}
      <p className={styles.note}>
        {decisif && 'En gras, celui qui fixe le délai. '}
        {prets === 1 && 'Un autre est prêt. '}
        {prets > 1 && `Les ${prets} autres sont prêts. `}
        {seuils && 'Plus de 24 h : séance allégée. Plus de 48 h : pas de max.'}
      </p>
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
