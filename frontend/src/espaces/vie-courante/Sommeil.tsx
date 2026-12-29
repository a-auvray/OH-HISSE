import { useState } from 'react'

import { Depliant } from '../../commun/Depliant'
import { nombre } from '../../commun/format'
import { BarresDeNuits } from './BarresDeNuits'
import { basculer, derniersJours, useNuits } from './etat'
import styles from './Sommeil.module.css'

const PERIODES = [7, 14, 30] as const
const PLUS_LONGUE = 30

/** Les dernières nuits, avec le repère des 7 h et des 6 h (note 05). Une nuit se touche pour lire sa durée. */
export function Sommeil() {
  const [nuits] = useNuits(PLUS_LONGUE)
  const [periode, setPeriode] = useState<number>(PLUS_LONGUE)
  const [ouvertes, setOuvertes] = useState<ReadonlySet<string>>(new Set())

  if (nuits.etat === 'chargement') return <p className={styles.attente}>Un instant…</p>
  if (nuits.etat === 'erreur')
    return (
      <p className={styles.erreur} role="alert">
        {nuits.message}
      </p>
    )

  const jours = derniersJours(periode)
  // Les chiffres ne comptent que les nuits montrées : ce qu'on lit et ce qu'on voit disent la même chose.
  const notees = nuits.valeur.filter((n) => jours.includes(n.date))
  const moyenne = notees.length ? notees.reduce((s, n) => s + n.heures, 0) / notees.length : null
  const courtes = notees.filter((n) => n.heures < 6).length

  return (
    <section className={styles.sommeil} aria-label="Sommeil">
      <div className={styles.resume}>
        <div className={styles.moyenne}>
          <p className={styles.etiquette}>Moyenne sur {periode} jours</p>
          <p className={styles.geant}>
            {moyenne !== null ? `${nombre(Math.round(moyenne * 10) / 10)} h` : '—'}
          </p>
        </div>
        <div>
          <p className={styles.etiquette}>Nuits notées</p>
          <p className={styles.moyen}>{notees.length}</p>
        </div>
        <div>
          <p className={styles.etiquette}>Moins de 6 h</p>
          <p className={styles.moyen}>{courtes}</p>
        </div>
        <div className={styles.periodes} role="group" aria-label="Nuits à montrer">
          {PERIODES.map((p) => (
            <button key={p} type="button" aria-pressed={periode === p} onClick={() => setPeriode(p)}>
              {p} nuits
            </button>
          ))}
        </div>
      </div>

      <div className={styles.trace}>
        <BarresDeNuits
          key={periode}
          jours={jours}
          nuits={notees}
          ouvertes={ouvertes}
          onBasculer={(date) => setOuvertes((avant) => basculer(avant, date))}
        />
        <Depliant titre="Ce que change une nuit courte" className={styles.note}>
          <p>
            Moins de 6 h : la séance du lendemain est allégée. Moins de 4 h : pas de tentative de max.
            {notees.length > 0 && ' Touche une nuit pour voir sa durée.'}
          </p>
        </Depliant>
      </div>
    </section>
  )
}
