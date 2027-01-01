import type { CSSProperties } from 'react'

import type { ReglagesRappels } from '../../../api/types'
import { mats, plages } from './bande'
import styles from './BandeDuJour.module.css'

/**
 * La journée des rappels, d'un minuit à l'autre : la corde couvre les heures où l'appli peut parler, et chaque
 * rappel est un pavillon à son heure. Tout bouge avec les champs d'à côté, qui disent déjà la même chose.
 */
export function BandeDuJour({ reglages: r }: { reglages: ReglagesRappels }) {
  return (
    <div className={styles.bande} aria-hidden="true">
      {plages(r.debut, r.fin).map(([a, b], i) => (
        <i key={i} className={styles.plage} style={{ '--a': a, '--b': b } as CSSProperties} />
      ))}
      {mats(r).map((m) => (
        <span
          key={m.cle}
          className={styles.mat}
          data-gauche={m.gauche || undefined}
          style={{ '--x': m.x, '--etage': m.etage } as CSSProperties}
        >
          <b>{m.nom}</b>
        </span>
      ))}
      {[0, 6, 12, 18, 24].map((h) => (
        <small key={h} style={{ '--x': h / 24 } as CSSProperties}>
          {h} h
        </small>
      ))}
    </div>
  )
}
