import { useMemo } from 'react'

import { charge } from '../../../commun/format'
import { Corde } from '../pieces/Corde'
import type { Point } from '../pieces/torons'
import { type Ecran, lampe, plaques, type Repere } from './geometrie'
import styles from './Sonde.module.css'

/** Où en est la lampe : au fond (à rejoindre), hissée à la surface (atteint), ou éteinte. */
export type EtatLampe = 'fond' | 'surface' | 'eteinte'

/**
 * La ligne de sonde : une corde descend sous l'eau jusqu'à la lampe, qui est l'objectif. Chaque plaque est
 * à la profondeur de sa valeur. Objectif atteint, on hisse : la corde remonte avec la lampe.
 */
export function Sonde({
  ecran,
  titre,
  cible,
  externe,
  reperes,
  etat,
  pourcentage,
}: {
  ecran: Ecran
  titre: string
  cible: number | null
  externe: boolean
  reperes: readonly Repere[]
  etat: EtatLampe
  pourcentage: number | null
}) {
  const { l, h, u } = ecran
  const [x, fond] = lampe(ecran)
  const surface = h * 0.3
  const pose = useMemo(
    () =>
      cible === null ? [] : plaques(reperes, cible, { haut: h * 0.225, fond, ecart: Math.max(43, 60 * u) }),
    [reperes, cible, h, fond, u],
  )
  const nue = cible === null && etat === 'eteinte'
  const anneau = fond - 50 * u
  const bout = nue ? h * 1.02 : anneau
  const trace = useMemo<Point[]>(() => verticale(x, -20, bout), [x, bout])
  // Un max déjà au-delà de la cible : la corde continue sous la lampe, jusqu'à lui.
  const plusBas = Math.max(...pose.map((p) => p.y))
  const suite = useMemo<Point[]>(
    () => (plusBas > fond ? verticale(x, fond + 34 * u, plusBas + 26 * u) : []),
    [x, fond, plusBas, u],
  )

  return (
    <div
      className={styles.sonde}
      data-lampe={etat}
      data-nue={nue || undefined}
      style={{
        ['--x' as string]: `${x}px`,
        ['--fond' as string]: `${fond}px`,
        ['--monte' as string]: `${surface - fond}px`,
        ['--place' as string]: `${l - x - 78 * u}px`,
      }}
    >
      {/* Le monde peint toujours sa lampe : quand elle n'est plus au fond, l'eau noire la couvre. */}
      <i className={styles.nuit} />
      <i className={styles.jour} />
      <div className={styles.treuil}>
        <i className={styles.lueur} />
        {/* La main passe près de la lampe : la corde et ses plaques se balancent avec la lumière (monde.ts). */}
        <svg className={styles.corde} width={l} height={h} data-balancier={etat === 'fond' ? 0 : undefined}>
          <Corde trace={trace} epaisseur={Math.max(9, 14 * u)} />
          <Corde trace={suite} epaisseur={Math.max(9, 14 * u)} delai={500} />
          {!nue && <Fanal x={x} y={fond} u={u} />}
        </svg>
        {cible !== null && (
          <p className={styles.but} style={{ top: fond }}>
            <b>{charge(cible, externe)}</b>
            <span>
              {externe ? 'à la barre' : 'de lest'}, {etat === 'surface' ? 'c’est fait' : 'ton objectif'}
            </span>
          </p>
        )}
      </div>
      {pose.length > 0 && (
        <ul className={styles.plaques} aria-label="Repères sur la corde">
          {pose.map((p, i) => (
            <li
              key={p.quoi}
              style={{
                ['--y' as string]: `${p.y}px`,
                ['--ecarte' as string]: `${p.yTexte - p.y}px`,
                ['--rang' as string]: i,
              }}
            >
              <i data-balancier={etat === 'fond' ? p.y : undefined} />
              <svg width={34 * u} height="1" aria-hidden="true">
                <path d={`M0 0L${34 * u} ${p.yTexte - p.y}`} />
              </svg>
              <p>
                <b>{charge(p.valeur, externe)}</b>
                <span>{p.quoi}</span>
              </p>
            </li>
          ))}
        </ul>
      )}
      {pourcentage !== null && (
        <span
          className="sr-only"
          role="progressbar"
          aria-label={titre}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(pourcentage)}
        />
      )}
    </div>
  )
}

const verticale = (x: number, haut: number, bas: number): Point[] =>
  Array.from({ length: 15 }, (_, i) => [x, haut + ((bas - haut) * i) / 14] as const)

/** Un fanal de laiton : l'anneau, le chapeau, le verre et ses barreaux. La lumière, c'est le monde. */
function Fanal({ x, y, u }: { x: number; y: number; u: number }) {
  return (
    <g className={styles.fanal} transform={`translate(${x} ${y}) scale(${u})`} aria-hidden="true">
      <circle cy={-44} r={9} fill="none" stroke="#3a2710" strokeWidth={7} />
      <circle cy={-44} r={9} fill="none" stroke="#e2b26a" strokeWidth={3.5} />
      <rect x={-17} y={-26} width={34} height={50} rx={9} className={styles.verre} />
      <path d="M-24 -23L-13 -36H13L24 -23Z" fill="#7a5222" />
      <path d="M-24 -23L-13 -36H-4L-9 -23Z" fill="#d3a25a" />
      <path d="M-12 -23V24M12 -23V24M-18 0H18" stroke="#5b3c17" strokeWidth={3} fill="none" />
      <path d="M-24 24H24L19 36H-19Z" fill="#6b471d" />
      <path d="M-24 24H-8L-6 36H-19Z" fill="#c08f49" />
    </g>
  )
}
