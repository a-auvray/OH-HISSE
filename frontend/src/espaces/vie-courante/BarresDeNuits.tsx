import type { CSSProperties } from 'react'

import type { Nuit } from '../../api/types'
import { depuisIso, duree } from '../../commun/format'
import styles from './BarresDeNuits.module.css'

/** Hauteur du graphique, en heures : une nuit plus longue remplit la barre, sa durée reste exacte. */
const MAX_H = 10
/** Sous cette durée, la barre est trop courte pour porter sa durée : elle se pose au-dessus. */
const TROP_COURTE_H = 3

const JOUR_LONG = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
const JOUR_COURT = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric' })
const JOUR_SERRE = new Intl.DateTimeFormat('fr-FR', { weekday: 'narrow', day: 'numeric' })

interface Props {
  /** Les jours à montrer, du plus ancien au plus récent (AAAA-MM-JJ). */
  jours: readonly string[]
  nuits: readonly Nuit[]
  /** Les dates dont la durée est affichée. */
  ouvertes: ReadonlySet<string>
  onBasculer: (date: string) => void
}

/** Un jour écrit sous la barre : tous sur une semaine, un sur deux sur quatorze jours, un sur trois sur un mois. */
function etiquetteDuJour(jour: string, rang: number, total: number): string {
  const pas = total <= 14 ? 2 : 3
  return (total - 1 - rang) % pas === 0 ? JOUR_SERRE.format(depuisIso(jour)) : ''
}

/**
 * Une barre par nuit. Chaque nuit notée est un bouton (souris, doigt, clavier) : un appui affiche sa
 * durée sur la barre, un autre la retire, et plusieurs peuvent rester affichées. Un jour sans nuit
 * notée n'est qu'un pointillé, sans action.
 */
export function BarresDeNuits({ jours, nuits, ouvertes, onBasculer }: Props) {
  const parJour = new Map(nuits.map((n) => [n.date, n]))

  return (
    <div className={styles.graphique} role="group" aria-label="Heures de sommeil, nuit par nuit">
      {[7, 6].map((h) => (
        <span
          key={h}
          className={styles.repere}
          data-alerte={h === 6 || undefined}
          style={{ '--h': h / MAX_H } as CSSProperties}
          aria-hidden="true"
        >
          <span>{h} h</span>
        </span>
      ))}
      <div
        className={styles.colonnes}
        style={{ gridTemplateColumns: `repeat(${jours.length}, minmax(18px, 1fr))` }}
      >
        {jours.map((jour, i) => {
          const nuit = parJour.get(jour)
          const ouverte = ouvertes.has(jour)
          return (
            <div
              key={jour}
              className={styles.colonne}
              style={
                {
                  '--rang': i,
                  '--h': nuit ? Math.min(1, Math.max(0.015, nuit.heures / MAX_H)) : 0,
                } as CSSProperties
              }
            >
              {nuit ? (
                <button
                  type="button"
                  className={styles.nuit}
                  aria-pressed={ouverte}
                  aria-label={`${JOUR_LONG.format(depuisIso(jour))} : ${duree(nuit.heures)}`}
                  data-courte={nuit.heures < 6 || undefined}
                  onClick={() => onBasculer(jour)}
                >
                  <span className={styles.pousse}>
                    <span className={styles.barre} />
                  </span>
                  {ouverte && (
                    <span
                      className={styles.duree}
                      data-au-dessus={nuit.heures < TROP_COURTE_H || undefined}
                      aria-hidden="true"
                    >
                      {duree(nuit.heures)}
                    </span>
                  )}
                </button>
              ) : (
                <span className={styles.vide} title="Pas notée" />
              )}
              <span className={styles.jour} aria-hidden="true">
                {jours.length > 7 ? (
                  etiquetteDuJour(jour, i, jours.length)
                ) : (
                  <>
                    <span data-long>{JOUR_COURT.format(depuisIso(jour))}</span>
                    <span data-serre>{JOUR_SERRE.format(depuisIso(jour))}</span>
                  </>
                )}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
