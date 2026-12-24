import { useId } from 'react'

import styles from './RoseDesVents.module.css'

const LIGNES = [-26, -9, 9, 26]

/**
 * Le vent vu du ciel : le nord en haut, et des filets d'air qui traversent la rose dans le sens où il
 * souffle. Plus il est fort, plus ils filent vite. Sans direction connue, la rose reste vide.
 */
export function RoseDesVents({ de, kmh }: { de: number | null; kmh: number | null }) {
  const id = useId()
  const v = Math.max(2, kmh ?? 0)
  return (
    <svg className={styles.rose} viewBox="-50 -50 100 100" aria-hidden="true">
      <clipPath id={id}>
        <circle r="38" />
      </clipPath>
      <circle r="44" className={styles.cercle} />
      {Array.from({ length: 16 }, (_, i) => (
        <line
          key={i}
          y1={-44}
          y2={i % 4 === 0 ? -36 : -40}
          transform={`rotate(${i * 22.5})`}
          className={styles.cran}
        />
      ))}
      <path d="M0 -50 L6 -39 L-6 -39 Z" className={styles.nord} />
      {de !== null && (
        <g className={styles.vent} style={{ rotate: `${de + 180}deg` }}>
          <g clipPath={`url(#${id})`} className={styles.filets}>
            {LIGNES.map((x, i) => (
              <path
                key={x}
                d={`M${x} 48 C${x - 4} 24 ${x + 4} 0 ${x} -48`}
                style={{
                  animationDuration: `${(20 / v).toFixed(2)}s`,
                  animationDelay: `${(-i * 7.3) / v}s`,
                }}
              />
            ))}
          </g>
          <path d="M0 -34 L11 4 L0 -4 L-11 4 Z" className={styles.pointe} />
          <line y1="-4" y2="30" className={styles.hampe} />
        </g>
      )}
    </svg>
  )
}
