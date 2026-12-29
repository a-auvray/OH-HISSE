import { type KeyboardEvent, type PointerEvent, useEffect, useMemo, useRef, useState } from 'react'

import type { Conditions, Niveau } from '../../../api/types'
import { nombre } from '../../../commun/format'
import { ecrireHeure, HEURE, hauteurA, ms, nomDuJour, type PointMaree, rangEnCours } from './temps'
import styles from './Maree.module.css'

const COULEUR: Record<Niveau, string> = {
  vert: 'var(--feu-vert)',
  rouge: 'var(--feu-rouge)',
  noir: 'var(--feu-noir)',
}
const NOM = { vert: 'vert', rouge: 'rouge', noir: 'noir' } as const
/** En hauteur, la bande de marée est dessinée sur 330 unités. */
const H = 330
const Y_DANGER = 216

interface Props {
  conditions: Conditions
  courbe: readonly PointMaree[]
  maintenant: number
  /** L'heure regardée (celle de maintenant si on n'a rien choisi). */
  instant: number
  /** Jusqu'où l'on peut regarder. */
  fin: number
  /** La dernière heure franchie en faisant glisser : `lache` vaut vrai quand on relâche. */
  choisir: (instant: number, lache: boolean) => void
}

function dimensions() {
  const largeur = window.innerWidth
  // Écran étroit : la même unité que Conditions.module.css, et moitié moins d'heures pour lire les textes.
  if (largeur < 900) return { u: Math.min(1, Math.max(0.6, largeur / 760)), largeur, fenetre: 12 }
  return { u: Math.min(largeur / 1920, window.innerHeight / 940), largeur, fenetre: 24 }
}

/**
 * La marée d'un bord à l'autre de l'écran, et le danger heure par heure dessous. On l'attrape pour
 * avancer dans la journée : tout le monde suit. Relâchée, elle se cale sur l'heure pleine.
 */
export function Maree({ conditions, courbe, maintenant, instant, fin, choisir }: Props) {
  const [{ u, largeur, fenetre }, mesurer] = useState(dimensions)
  useEffect(() => {
    const suivre = () => mesurer(dimensions())
    window.addEventListener('resize', suivre)
    return () => window.removeEventListener('resize', suivre)
  }, [])

  const zone = useRef<HTMLDivElement>(null)
  const [tire, setTire] = useState(false)
  const heures = conditions.heures
  const debut = ms(heures[0]?.instant ?? conditions.maintenant.instant)
  const marge = 72 * u
  const pas = (largeur - 2 * marge) / fenetre
  // Au-delà de ce que l'écran montre, la bande glisse sous le repère au lieu de le laisser sortir.
  const glisse = Math.max(0, ((instant - debut) / HEURE - fenetre + 1) * pas)
  const x = (t: number) => marge + ((t - debut) / HEURE) * pas
  const y = (h: number) => (180 - (Math.max(0, Math.min(8.5, h)) / 8) * 108) * u
  const actif = rangEnCours(heures, instant)

  const heureSous = (e: PointerEvent) =>
    Math.min(fin, Math.max(maintenant, debut + ((e.clientX - marge + glisse) / pas) * HEURE))
  const prendre = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    e.currentTarget.setPointerCapture?.(e.pointerId)
    setTire(true)
    choisir(heureSous(e), false)
  }
  const lacher = (e: PointerEvent<HTMLDivElement>) => {
    if (!tire) return
    setTire(false)
    choisir(heureSous(e), true)
  }
  const auClavier = (e: KeyboardEvent) => {
    const saut =
      { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 6, PageDown: -6 }[e.key] ?? 0
    if (saut) choisir(instant + saut * HEURE, true)
    else if (e.key === 'Home') choisir(maintenant, true)
    else if (e.key === 'End') choisir(fin, true)
    else return
    e.preventDefault()
    e.stopPropagation()
  }

  // Le tracé ne change qu'avec la météo ou la fenêtre, jamais pendant qu'on tire.
  const dessin = useMemo(() => {
    const bout = ms(heures.at(-1)?.instant ?? conditions.maintenant.instant)
    const points: string[] = []
    const de = debut - (marge / pas) * HEURE - HEURE
    for (let t = de; t <= bout + HEURE; t += HEURE / 6) {
      const h = hauteurA(courbe, t)
      if (h !== null) points.push(`${x(t).toFixed(1)} ${y(h).toFixed(1)}`)
    }
    const trait = points.length ? `M${points.join('L')}` : ''
    const reperes = conditions.marees.filter((m) => ms(m.instant) > debut && ms(m.instant) < bout)
    return (
      <>
        <path
          className={styles.eau}
          d={`${trait}L${x(bout + HEURE)} ${H * 3 * u}L${x(de)} ${H * 3 * u}Z`}
          fill="url(#eau-maree)"
        />
        <path className={styles.surface} d={trait} strokeWidth={Math.max(2.5, 3.6 * u)} pathLength={1} />
        {reperes.map((m) => (
          <g key={m.instant} transform={`translate(${x(ms(m.instant))} ${y(m.hauteur_m)})`}>
            <circle r={6 * u + 1} className={styles.repere} />
            <text y={27 * u + 6} className={styles.nom}>
              {m.type === 'PM' ? 'Pleine mer' : 'Basse mer'} {ecrireHeure(ms(m.instant))}
              {m.type === 'BM' && `, ${nombre(m.hauteur_m)}\u00a0m`}
            </text>
            {m.type === 'PM' && (
              <text y={49 * u + 9} className={styles.detail}>
                {nombre(m.hauteur_m)}&nbsp;m{m.coefficient ? `, coefficient ${m.coefficient}` : ''}
              </text>
            )}
          </g>
        ))}
        {heures.map((l, i) => {
          const heure = Number(ecrireHeure(ms(l.instant)).split('\u00a0')[0])
          return (
            <g key={l.instant}>
              <rect
                x={x(ms(l.instant)) + 1.5}
                y={Y_DANGER * u}
                width={Math.max(1, pas - 3)}
                height={13 * u}
                rx={3}
                fill={COULEUR[l.danger]}
                className={l.danger === 'noir' ? styles.noir : undefined}
              />
              {i > 0 && heure % 3 === 0 && (
                <text x={x(ms(l.instant))} y={(Y_DANGER + 34) * u + 4} className={styles.heure}>
                  {heure === 0 ? nomDuJour(ms(l.instant), maintenant) : `${heure}\u00a0h`}
                </text>
              )}
            </g>
          )
        })}
      </>
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conditions, courbe, u, largeur])

  const hauteur = hauteurA(courbe, instant)
  const ici = x(instant) - glisse
  const surMaintenant = instant <= maintenant
  const bord = ici > largeur - 330 * u ? 'droit' : undefined
  return (
    <div className={styles.cadre}>
      <div
        ref={zone}
        className={styles.maree}
        data-tire={tire || undefined}
        role="slider"
        tabIndex={0}
        aria-label="Voyage dans le temps"
        aria-valuemin={0}
        aria-valuemax={Math.max(0, Math.round((fin - maintenant) / HEURE))}
        aria-valuenow={Math.max(0, Math.round((instant - maintenant) / HEURE))}
        aria-valuetext={
          surMaintenant
            ? 'maintenant'
            : `${nomDuJour(instant, maintenant)} à ${ecrireHeure(instant)}, danger ${NOM[heures[actif]?.danger ?? 'rouge']}`
        }
        onPointerDown={prendre}
        onPointerMove={(e) => tire && choisir(heureSous(e), false)}
        onPointerUp={lacher}
        onPointerCancel={lacher}
        onKeyDown={auClavier}
      >
        <svg className={styles.dessin} aria-hidden="true">
          <defs>
            <linearGradient id="eau-maree" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#02101a" stopOpacity="0.66" />
              <stop offset="0.24" stopColor="#02101a" stopOpacity="0.93" />
              <stop offset="1" stopColor="#02101a" stopOpacity="0.96" />
            </linearGradient>
          </defs>
          <g className={styles.bande} style={{ transform: `translateX(${-glisse}px)` }}>
            {dessin}
            <rect
              className={styles.actif}
              style={{
                transform: `translateX(${x(ms(heures[actif]?.instant ?? conditions.maintenant.instant))}px)`,
              }}
              x={-1}
              y={(Y_DANGER - 5) * u}
              width={pas + 2}
              height={23 * u}
              rx={5}
            />
          </g>
        </svg>
        <div className={styles.repereHeure} style={{ transform: `translateX(${ici}px)` }}>
          <b data-bord={bord}>{ecrireHeure(instant)}</b>
          {hauteur !== null && <i style={{ transform: `translateY(${y(hauteur)}px)` }} />}
        </div>
      </div>
      {!surMaintenant && (
        <div
          className={styles.retour}
          style={{ transform: `translateX(${ici}px)` }}
          data-tire={tire || undefined}
        >
          <button type="button" data-bord={bord} onClick={() => choisir(maintenant, true)}>
            Maintenant
          </button>
        </div>
      )}
    </div>
  )
}
