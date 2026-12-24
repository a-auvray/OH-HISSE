import { AxisBottom, AxisLeft } from '@visx/axis'
import { curveMonotoneX } from '@visx/curve'
import { LinearGradient } from '@visx/gradient'
import { GridRows } from '@visx/grid'
import { Group } from '@visx/group'
import { scaleLinear, scaleTime } from '@visx/scale'
import { AreaClosed, LinePath } from '@visx/shape'
import { motion } from 'motion/react'
import { type MouseEvent, useId, useState } from 'react'

import { dateCourte, depuisIso, nombre } from '../../commun/format'
import { Bandes } from './Bandes'
import { legendePoint, type Point } from './chronologie'
import type { Bande } from './periodes'
import styles from './Courbe.module.css'

interface Props {
  points: Point[]
  largeur: number
  hauteur: number
  unite: string
  /** Un total par semaine ou par mois : des barres depuis zéro, jamais reliées. */
  barres?: boolean
  bandes?: readonly Bande[]
}

const MARGES = { haut: 24, droite: 24, bas: 40, gauche: 56 }
const quand = (p: Point) => depuisIso(p.date)
const y = (p: Point) => p.valeur

/** Courbe d'évolution (aire dégradée, tracé animé) ou barres, avec le détail au survol. */
export function Courbe({ points, largeur, hauteur, unite, barres = false, bandes }: Props) {
  const degrade = `degrade${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const [survol, setSurvol] = useState<Point | null>(null)
  const l = Math.max(0, largeur - MARGES.gauche - MARGES.droite)
  const h = Math.max(0, hauteur - MARGES.haut - MARGES.bas)

  const dates = points.map(quand)
  const valeurs = points.map(y)
  const min = Math.min(...valeurs)
  const max = Math.max(...valeurs)
  const marge = (max - min) * 0.15 || Math.max(1, max * 0.1)

  const echelleX = scaleTime({
    range: [0, l],
    domain:
      points.length > 1
        ? [dates[0]!, dates.at(-1)!]
        : [new Date(+dates[0]! - 864e5), new Date(+dates[0]! + 864e5)],
  })
  const echelleY = scaleLinear({
    range: [h, 0],
    domain: barres ? [0, max * 1.05 || 1] : [Math.max(0, min - marge), max + marge],
    nice: true,
  })
  const pas = l / Math.max(1, points.length)
  const epaisseur = Math.min(48, pas * 0.7)
  // Des barres régulières ; une courbe, elle, respecte l'écart entre les dates.
  const abscisse = (p: Point) => (barres ? (points.indexOf(p) + 0.5) * pas : echelleX(quand(p)))
  const saut = Math.max(1, Math.ceil(points.length / 6))

  function suivre(evenement: MouseEvent<SVGRectElement>) {
    const cadre = evenement.currentTarget.getBoundingClientRect()
    const souris = evenement.clientX - cadre.left
    const proche = points.reduce((a, b) =>
      Math.abs(abscisse(b) - souris) < Math.abs(abscisse(a) - souris) ? b : a,
    )
    setSurvol(proche)
  }

  return (
    <div className={styles.courbe}>
      <svg width={largeur} height={hauteur} role="img" aria-label={`Évolution en ${unite}`}>
        <LinearGradient
          id={degrade}
          from="var(--streetlifting)"
          to="var(--streetlifting)"
          fromOpacity={0.45}
          toOpacity={0}
        />
        <Group left={MARGES.gauche} top={MARGES.haut}>
          <Bandes bandes={bandes} largeur={l} hauteur={h} />
          <GridRows scale={echelleY} width={l} numTicks={5} stroke="#2c2420" strokeDasharray="3 5" />
          {!barres && (
            <>
              <AreaClosed
                data={points}
                x={(p) => abscisse(p)}
                y={(p) => echelleY(y(p))}
                yScale={echelleY}
                curve={curveMonotoneX}
                fill={`url(#${degrade})`}
              />
              <LinePath data={points} x={(p) => abscisse(p)} y={(p) => echelleY(y(p))} curve={curveMonotoneX}>
                {({ path }) => (
                  <motion.path
                    d={path(points) ?? ''}
                    fill="none"
                    stroke="var(--streetlifting-clair)"
                    strokeWidth={3}
                    strokeLinecap="round"
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }}
                  />
                )}
              </LinePath>
            </>
          )}
          {barres &&
            points.map((p, i) => (
              <motion.rect
                key={p.date}
                x={abscisse(p) - epaisseur / 2}
                y={echelleY(y(p))}
                width={epaisseur}
                height={Math.max(0, h - echelleY(y(p)))}
                rx={3}
                fill={survol === p ? 'var(--streetlifting-clair)' : 'var(--streetlifting)'}
                initial={{ opacity: 0 }}
                animate={{ opacity: p.enCours ? 0.5 : 1 }}
                transition={{ delay: (i / points.length) * 0.5 }}
              />
            ))}
          {(barres ? [] : points).map((p, i) => (
            <motion.circle
              key={p.date}
              cx={abscisse(p)}
              cy={echelleY(y(p))}
              r={survol === p ? 7 : 4}
              fill={survol === p ? 'var(--streetlifting-clair)' : '#110c09'}
              stroke="var(--streetlifting)"
              strokeWidth={2}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.4 + (i / points.length) * 0.8 }}
            />
          ))}
          {survol && (
            <line
              x1={abscisse(survol)}
              x2={abscisse(survol)}
              y1={0}
              y2={h}
              stroke="var(--streetlifting)"
              strokeOpacity={0.5}
              strokeDasharray="4 4"
            />
          )}
          <AxisLeft
            scale={echelleY}
            numTicks={5}
            stroke="transparent"
            tickStroke="transparent"
            tickFormat={(v) => nombre(Number(v))}
            tickLabelProps={{
              fill: 'var(--texte-faible)',
              fontSize: 11,
              fontFamily: 'var(--police-chiffres)',
            }}
          />
          {barres &&
            points.map(
              (p, i) =>
                i % saut === 0 && (
                  <text
                    key={p.date}
                    x={abscisse(p)}
                    y={h + 20}
                    textAnchor="middle"
                    fill="var(--texte-faible)"
                    fontSize={11}
                    fontFamily="var(--police-texte)"
                  >
                    {dateCourte(p.date)}
                  </text>
                ),
            )}
          {!barres && (
            <AxisBottom
              top={h}
              scale={echelleX}
              numTicks={Math.min(6, points.length)}
              stroke="#3a2f28"
              tickStroke="#3a2f28"
              tickFormat={(v) => dateCourte((v as Date).toISOString().slice(0, 10))}
              tickLabelProps={{
                fill: 'var(--texte-faible)',
                fontSize: 11,
                fontFamily: 'var(--police-texte)',
              }}
            />
          )}
          <rect
            width={l}
            height={h}
            fill="transparent"
            onMouseMove={suivre}
            onMouseLeave={() => setSurvol(null)}
          />
        </Group>
      </svg>

      {survol && (
        <div
          className={styles.bulle}
          style={{
            left: MARGES.gauche + abscisse(survol),
            top: MARGES.haut + echelleY(y(survol)),
          }}
        >
          <strong>
            {nombre(survol.valeur)} <span>{unite}</span>
          </strong>
          <span>{legendePoint(survol)}</span>
        </div>
      )}
    </div>
  )
}
