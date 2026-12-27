import { useEffect, useRef, useState } from 'react'

import type { Conditions } from '../../../api/types'
import styles from '../Accueil.module.css'
import { dansCombien, heureLongue, jourLong } from '../lecture'
import { monde } from '../monde/monde'
import { noterGeste } from './indices'
import { auQuart, revenir } from './useJournee'

const HEURE = 36e5

/**
 * L'horloge suit le ciel image par image : ses chiffres défilent avec la journée, dans un sens et dans
 * l'autre. Quand elle montre plus tard, elle grandit, dit de combien, et ramène à maintenant d'un clic.
 */
export function Horloge({ decalage, survoler }: { decalage: number; survoler: (oui: boolean) => void }) {
  const [depart] = useState(() => monde.instant)
  const heure = useRef<HTMLElement>(null)
  const jour = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    let vue = -1
    return monde.surImage((instant) => {
      const minute = Math.floor(instant / 6e4)
      if (minute === vue) return
      vue = minute
      if (heure.current) heure.current.textContent = heureLongue(instant)
      if (jour.current) jour.current.textContent = jourLong(instant)
    })
  }, [])
  const plusTard = decalage > 0
  return (
    <>
      <button
        type="button"
        className={styles.heure}
        data-plus-tard={plusTard || undefined}
        aria-label={
          plusTard
            ? `${heureLongue(monde.instant)}, ${dansCombien(decalage)}. Revenir à maintenant`
            : `${heureLongue(monde.instant)}`
        }
        aria-disabled={!plusTard}
        onClick={revenir}
        onPointerEnter={() => survoler(true)}
        onPointerLeave={() => survoler(false)}
      >
        <b ref={heure}>{heureLongue(depart)}</b>
      </button>
      <span className={styles.jour}>
        <span ref={jour}>{jourLong(depart)}</span>
        {plusTard && <em>{dansCombien(decalage)}</em>}
      </span>
      {plusTard && (
        <button type="button" className={styles.revenir} onClick={revenir}>
          Revenir à maintenant <kbd aria-hidden="true">Échap</kbd>
        </button>
      )}
    </>
  )
}

const FEUX = { vert: 'mer au vert', rouge: 'mer au rouge', noir: 'mer au noir' } as const

/**
 * Les vingt-quatre heures qui viennent, au ras du haut de l'écran : le danger de chaque heure, le lever et
 * le coucher du soleil, et l'heure regardée. Elle ne se montre que quand la journée défile, et se tire aussi.
 */
export function Reglette({
  mer,
  decalage,
  maintenant,
  montree,
}: {
  mer: Conditions | null
  decalage: number
  maintenant: Date
  montree: boolean
}) {
  const debut = maintenant.getTime()
  const horizon = mer ? monde.horizon : 0
  if (!mer || horizon < 2) return null
  const place = (t: number) => ((t - debut) / HEURE / horizon) * 100
  const dedans = (t: number) => t > debut && t < debut + horizon * HEURE
  const heures = mer.heures
    .map((h) => ({ ...h, t: new Date(h.instant).getTime() }))
    .filter((h) => h.t > debut - HEURE && h.t < debut + horizon * HEURE)
  const astres = mer.soleil
    .flatMap((s) => [new Date(s.lever).getTime(), new Date(s.coucher).getTime()])
    .filter(dedans)
  const danger = monde.prevision(debut + decalage * HEURE)?.danger
  return (
    <div className={styles.reglette} data-montree={montree || undefined}>
      <div className={styles.bande} aria-hidden="true">
        {heures.map((h) => {
          // Une heure va de h à h+1, comme partout dans l'appli.
          const a = Math.max(0, place(h.t))
          const b = Math.min(100, place(h.t + HEURE))
          return (
            <i
              key={h.instant}
              data-niveau={h.danger}
              style={{ left: `${a}%`, width: `calc(${b - a}% - 2px)` }}
            />
          )
        })}
        {astres.map((t) => (
          <u key={t} style={{ left: `${place(t)}%` }} />
        ))}
        {heures
          .filter(
            (h) =>
              new Date(h.t).getHours() % 3 === 0 &&
              place(h.t) > 2.5 &&
              place(h.t) < 97.5 &&
              astres.every((t) => Math.abs(place(t) - place(h.t)) > 1.6),
          )
          .map((h) => (
            <span key={h.instant} style={{ left: `${place(h.t)}%` }}>
              {new Date(h.t).getHours()}&nbsp;h
            </span>
          ))}
        <s style={{ transform: `translateX(${(decalage / horizon) * 100}%)` }}>
          <b />
        </s>
      </div>
      <input
        type="range"
        min={0}
        max={horizon}
        step={0.25}
        value={decalage}
        aria-label="Heure regardée"
        aria-valuetext={
          decalage === 0
            ? 'Maintenant'
            : `${heureLongue(debut + decalage * HEURE)}, ${dansCombien(decalage)}${danger ? `, ${FEUX[danger]}` : ''}`
        }
        onChange={(e) => {
          monde.regarderHeure(auQuart(Number(e.target.value), Date.now()))
          noterGeste('molette')
        }}
      />
    </div>
  )
}
