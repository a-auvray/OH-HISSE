import { useId, useMemo } from 'react'

import styles from './Corde.module.css'
import { chemin, type Point, torons } from './torons'

/**
 * Un vrai cordage le long d'un tracé (à poser dans un <svg>). Il se déroule d'un bout à l'autre quand il
 * apparaît, en deux élans. `cle` change : il se déroule de nouveau.
 */
export function Corde({
  trace,
  epaisseur = 13,
  delai = 0,
  derouler = true,
}: {
  trace: readonly Point[]
  epaisseur?: number
  delai?: number
  derouler?: boolean
}) {
  const id = useId()
  const { d, toron, eclat } = useMemo(
    () => ({ d: chemin(trace), ...torons(trace, epaisseur) }),
    [trace, epaisseur],
  )
  if (trace.length < 2) return null
  return (
    <g aria-hidden="true">
      <mask id={id} maskUnits="userSpaceOnUse" x="-9999" y="-9999" width="19998" height="19998">
        <path
          d={d}
          pathLength={1}
          className={derouler ? styles.deroule : undefined}
          style={{ animationDelay: `${delai}ms` }}
          fill="none"
          stroke="#fff"
          strokeWidth={epaisseur * 3}
          strokeDasharray="1.02"
        />
      </mask>
      <g mask={`url(#${id})`} fill="none" strokeLinecap="round">
        <path
          d={d}
          transform={`translate(0 ${epaisseur * 0.7})`}
          stroke="#01090f"
          strokeOpacity={0.5}
          strokeWidth={epaisseur * 0.92}
        />
        <path d={d} stroke="#5d3d18" strokeWidth={epaisseur} />
        <path d={toron} stroke="#d8ac69" strokeWidth={epaisseur * 0.43} />
        <path d={eclat} stroke="#fbe6bd" strokeWidth={epaisseur * 0.155} />
      </g>
    </g>
  )
}
