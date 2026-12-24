import { useState } from 'react'

import { BarresDeNuits } from './BarresDeNuits'
import { basculer, derniersJours, useNuits } from './etat'
import styles from './SemaineDeNuits.module.css'

/**
 * Les sept dernières nuits à côté de la saisie du matin : la nuit qu'on note y pousse aussitôt.
 * `instant` est celui de l'état du jour : il change à chaque relecture, et les nuits sont relues avec lui.
 */
export function SemaineDeNuits({ instant }: { instant: string }) {
  const [nuits] = useNuits(7, [instant])
  const [ouvertes, setOuvertes] = useState<ReadonlySet<string>>(new Set())

  if (nuits.etat === 'chargement') return <div className={styles.semaine} />
  if (nuits.etat === 'erreur')
    return (
      <p className={styles.erreur} role="alert">
        Les nuits de la semaine n’ont pas pu être lues.
      </p>
    )
  return (
    <div className={styles.semaine}>
      <BarresDeNuits
        jours={derniersJours(7)}
        nuits={nuits.valeur}
        ouvertes={ouvertes}
        onBasculer={(date) => setOuvertes((avant) => basculer(avant, date))}
      />
    </div>
  )
}
