import { useMemo } from 'react'

import styles from '../Accueil.module.css'
import type { Cap } from '../lecture'
import { HORIZON, PLOMB } from '../monde/monde'
import { Corde } from '../pieces/Corde'
import type { Fenetre } from './useFenetre'

/**
 * L'objectif, à l'aplomb de l'accueil : une corde pend d'un flotteur jusqu'à la lampe, au fond. Le trait
 * est ton niveau ; il descend à mesure que tu approches. C'est la même corde et la même lampe que dans
 * Objectifs : on plonge, et on les suit.
 */
export function Amarre({ cap, fenetre }: { cap: Cap; fenetre: Fenetre }) {
  const { hauteur, u } = fenetre
  const haut = HORIZON * hauteur + 62 * u
  const longueur = hauteur - haut - PLOMB.y * u
  const trace = useMemo(
    () =>
      Array.from({ length: 13 }, (_, i) => {
        const t = i / 12
        return [Math.sin(t * Math.PI * 1.4) * 5 * u * (1 - t), t * longueur] as const
      }),
    [longueur, u],
  )
  const y = cap.part === null ? null : cap.part * longueur
  return (
    <span
      className={styles.amarre}
      style={{ top: haut - hauteur, height: longueur }}
      aria-hidden="true"
      data-sans-niveau={y === null || undefined}
    >
      <svg width="1" height="1" overflow="visible">
        <g className={styles.balance}>
          <Corde trace={trace} epaisseur={Math.max(4.5, 7 * u)} delai={520} />
          <g className={styles.flotteur}>
            <ellipse cx={0} cy={0} rx={15 * u} ry={13 * u} fill="#c23a20" />
            <path
              d={`M${-14.4 * u} ${-3.6 * u}Q0 ${1.5 * u} ${14.4 * u} ${-3.6 * u}V${3.4 * u}Q0 ${8.5 * u} ${-14.4 * u} ${3.4 * u}Z`}
              fill="#f6f2e7"
            />
            <ellipse cx={-5 * u} cy={-7.5 * u} rx={5 * u} ry={2.4 * u} fill="#fff" opacity={0.4} />
          </g>
          {y !== null && (
            <rect
              className={styles.trait}
              x={-23 * u}
              y={y - 4 * u}
              width={46 * u}
              height={8 * u}
              rx={4 * u}
              fill="#f6f2e7"
            />
          )}
        </g>
      </svg>
      {y !== null && (
        <b className={styles.niveau} style={{ top: y }}>
          {cap.niveau}
        </b>
      )}
      <b className={styles.cible}>{cap.cible}</b>
    </span>
  )
}
