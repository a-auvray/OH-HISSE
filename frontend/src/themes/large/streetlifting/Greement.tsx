import {
  type CSSProperties,
  type PointerEvent as PointerReact,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { createPortal } from 'react-dom'

import type { TypeSeance } from '../../../api/types'
import { nombre } from '../../../commun/format'
import { useTheme } from '../../contexte'
import { Fonte } from '../pieces/Fonte'
import { COULEUR_TYPE } from '../pieces/Marque'
import { Pochoir } from '../pieces/Pochoir'
import { avancer, balancer, deriver, endormie, type Maille, maille, type Ressort } from './chaine'
import styles from './Greement.module.css'

/** Jusqu'où descendre la poignée pour qu'une série compte, en pixels de la main. */
const COURSE = 104
/** Où pend le poids avant la première série, et où il arrive après la dernière (part de la hauteur). */
const BAS = 0.6
const HAUT = 0.15
const POIGNEE = 0.4

/** La dernière série faite, le poids sort par le haut : on ne voit plus que ce qu'on a hissé. */
const SORTIE = -0.075

/** Où pendent les plaques : la première sous le poids, puis une par une. En pixels d'un écran de 1920 × 940. */
const placesDe = (n: number, total: number, grosseur: number) => {
  const u = Math.min(window.innerWidth / 1920, window.innerHeight / 940)
  const pas = Math.min(92, 440 / Math.max(1, total)) * u
  return { pas, places: Array.from({ length: n }, (_, i) => 252 * grosseur * u + i * pas) }
}

/** Ce qui est écrit dans la fonte : la charge, ou le poids du corps quand il n'y a rien d'autre à hisser. */
function gravure(charge: number | null, externe: boolean, corps: number | null): [string, string] {
  if (charge === null) return ['?', 'à choisir']
  if (charge !== 0 || externe) return [nombre(charge), 'kg']
  return corps === null ? ['PDC', ''] : [nombre(Math.round(corps * 10) / 10), 'kg, ton corps']
}

/**
 * Le gréement : un poids de fonte au bout d'une corde, et la poignée qui le hisse. Il est posé dans la page
 * entière, derrière l'en-tête : la corde descend du haut de l'écran et ne défile pas avec la séance.
 */
export function Greement({
  charge,
  externe,
  corps,
  maximum,
  series,
  faites,
  hisser,
}: {
  charge: number | null
  externe: boolean
  corps: number | null
  /** La plus grosse charge de la séance : elle donne l'échelle de la fonte. */
  maximum: number
  series: readonly { cle: string; reps: number; type: TypeSeance | null | undefined }[]
  /** Les séries faites, par leur clé : une plaque chacune, amarrée sous le poids. */
  faites: ReadonlySet<string>
  hisser: () => void
}) {
  const { animation } = useTheme()
  const vivant = animation === 'cinema'
  const repere = useRef<HTMLSpanElement>(null)
  const [page, setPage] = useState<HTMLElement | null>(null)
  useLayoutEffect(() => {
    setPage(repere.current?.closest('main') ?? repere.current?.parentElement ?? null)
  }, [])

  const poids = useRef<HTMLDivElement>(null)
  const poignee = useRef<HTMLDivElement>(null)
  const total = series.length
  const plaques = series.filter((s) => faites.has(s.cle))
  const hissees = plaques.length
  const finie = total > 0 && hissees >= total
  const part = total ? hissees / total : 0

  // Le mouvement vit hors de React : quelques ressorts, qui dorment dès que tout est immobile.
  const etat = useRef({
    poids: { x: -900, v: 0 } as Ressort,
    poignee: { x: -500, v: 0 } as Ressort,
    angle: { x: 0, v: 0 } as Ressort,
    part: 0,
    finie: false,
    vivant: false,
    mailles: new Map<string, Maille>(),
    cles: [] as string[],
    total: 0,
    grosseur: 1,
    prise: null as number | null,
    main: 0,
    glisse: false,
    image: 0,
    avant: 0,
  })
  const reveiller = useRef<() => void>(() => undefined)
  const elements = useRef(new Map<string, HTMLElement>())

  useLayoutEffect(() => {
    if (!page) return
    const e = etat.current
    const buts = () => {
      const h = window.innerHeight
      return {
        poids: h * (e.finie ? SORTIE : BAS + (HAUT - BAS) * e.part) - e.main * 0.9,
        poignee: e.finie ? -h * 0.25 : h * POIGNEE + e.main,
      }
    }
    const chaine = () => {
      const liste = e.cles.map((c) => e.mailles.get(c)!)
      return { liste, ...placesDe(liste.length, e.total, e.grosseur) }
    }
    const poser = () => {
      if (poids.current)
        poids.current.style.transform = `translate3d(0,${e.poids.x.toFixed(1)}px,0) rotate(${e.angle.x.toFixed(3)}deg)`
      if (poignee.current) poignee.current.style.transform = `translate3d(0,${e.poignee.x.toFixed(1)}px,0)`
      const { liste, pas } = chaine()
      const cotes = deriver(liste, e.angle.x, pas)
      liste.forEach((m, i) => {
        const el = elements.current.get(e.cles[i]!)
        if (el)
          el.style.transform = `translate3d(${cotes[i]!.toFixed(1)}px,${m.y.x.toFixed(1)}px,0) rotate(${(m.angle.x - e.angle.x).toFixed(2)}deg)`
      })
    }
    const pas = (n: number) => {
      e.image = 0
      const but = buts()
      const { liste, places } = chaine()
      let reste = Math.min(0.05, e.avant ? (n - e.avant) / 1000 : 0.016)
      e.avant = n
      while (reste > 0) {
        const dt = Math.min(0.008, reste)
        reste -= dt
        avancer(e.poids, but.poids, 8.5, 0.52, dt)
        avancer(e.poignee, but.poignee, e.prise === null ? 9 : 30, e.prise === null ? 0.5 : 1, dt)
        avancer(e.angle, 0, 2.6, 0.2, dt)
        // Une plaque qui bute sous les autres pousse tout vers le haut.
        const choc = balancer(liste, places, e.angle.x, dt)
        if (choc) e.poids.v -= Math.min(140, choc * 0.1)
      }
      poser()
      const bouge =
        e.prise !== null ||
        Math.abs(e.poids.v) + Math.abs(e.poignee.v) > 1.5 ||
        Math.abs(but.poids - e.poids.x) + Math.abs(but.poignee - e.poignee.x) > 0.5 ||
        Math.abs(e.angle.v) + Math.abs(e.angle.x) > 0.02 ||
        !endormie(liste, places)
      if (bouge) e.image = requestAnimationFrame(pas)
      else e.avant = 0
    }
    reveiller.current = () => {
      if (e.vivant) {
        if (!e.image) e.image = requestAnimationFrame(pas)
        return
      }
      // Animations réduites : tout est à sa place, tout de suite.
      const but = buts()
      e.poids = { x: but.poids, v: 0 }
      e.poignee = { x: but.poignee, v: 0 }
      e.angle = { x: 0, v: 0 }
      const { places } = chaine()
      e.cles.forEach((c, i) => e.mailles.set(c, maille(places[i]!)))
      poser()
    }
    const mesurer = () => reveiller.current()
    window.addEventListener('resize', mesurer)
    poser()
    return () => {
      window.removeEventListener('resize', mesurer)
      cancelAnimationFrame(e.image)
      e.image = 0
      e.avant = 0
    }
  }, [page])

  const [chiffre, unite] = gravure(charge, externe, corps)
  const grosseur = charge ? Math.max(0.68, 0.62 + 0.38 * Math.min(1, charge / maximum)) : 0.86
  const cles = plaques.map((p) => p.cle).join()

  // Avant l'affichage : une plaque neuve attend sous l'eau, jamais un instant à la mauvaise place.
  useLayoutEffect(() => {
    if (!page) return
    const e = etat.current
    const neuve = e.poids.x > -800
    e.cles = cles ? cles.split(',') : []
    e.total = total
    e.grosseur = grosseur
    const { places } = placesDe(e.cles.length, total, grosseur)
    for (const c of e.mailles.keys()) if (!e.cles.includes(c)) e.mailles.delete(c)
    e.cles.forEach((c, i) => {
      if (!e.mailles.has(c)) e.mailles.set(c, maille(places[i]! + (neuve ? window.innerHeight * 0.8 : 0)))
    })
    reveiller.current()
  }, [cles, total, grosseur, page])

  useEffect(() => {
    const e = etat.current
    const monte = part > e.part && e.part + part > 0
    e.vivant = vivant
    if (monte && vivant && e.poids.x > -800) {
      // Le coup de rein : la poignée plonge, la fonte part de côté.
      if (e.prise === null) e.poignee.v += 900
      e.angle.v += hissees % 2 ? 11 : -11
    }
    e.part = part
    e.finie = finie
    reveiller.current()
  }, [part, finie, hissees, vivant, page])

  const prendre = (ev: PointerReact) => {
    if (ev.button !== 0 || finie) return
    const e = etat.current
    e.prise = ev.clientY
    e.glisse = false
    ev.currentTarget.setPointerCapture?.(ev.pointerId)
    reveiller.current()
  }
  const tirer = (ev: PointerReact) => {
    const e = etat.current
    if (e.prise === null) return
    const course = Math.max(0, ev.clientY - e.prise)
    if (course > 6) e.glisse = true
    // Plus on tire, plus la corde résiste.
    e.main = Math.min(170, course * 0.86)
    if (course >= COURSE) {
      e.prise = null
      e.main = 0
      e.poids.v -= 320
      hisser()
    }
    reveiller.current()
  }
  const lacher = () => {
    const e = etat.current
    e.prise = null
    e.main = 0
    reveiller.current()
  }

  const dessin = (
    <div className={styles.greement} data-finie={finie || undefined}>
      <div className={styles.brise}>
        <div ref={poids} className={styles.pendu}>
          <i className={styles.brin} />
          <Fonte className={styles.fonte} chiffre={chiffre} unite={unite} grosseur={grosseur} />
          <div
            aria-hidden="true"
            style={
              { '--haut': `calc(${Math.min(92, 440 / Math.max(1, total))} * var(--u))` } as CSSProperties
            }
          >
            {plaques.map((s) => (
              <div
                key={s.cle}
                className={styles.plaque}
                style={{ '--type': COULEUR_TYPE[s.type ?? 'volume'] } as CSSProperties}
                ref={(el) => {
                  if (el) elements.current.set(s.cle, el)
                  else elements.current.delete(s.cle)
                }}
              >
                <i className={styles.maillon} />
                <span>
                  <Pochoir texte={String(s.reps)} couleur="var(--encre-nuit)" muet />
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div ref={poignee} className={styles.tire}>
        <i className={styles.brin} />
        <button
          type="button"
          className={styles.poignee}
          aria-label="Hisser la série suivante"
          disabled={finie}
          onPointerDown={prendre}
          onPointerMove={tirer}
          onPointerUp={lacher}
          onPointerCancel={lacher}
          onClick={() => {
            // Une traction n'est pas un clic : elle a déjà compté, ou on a changé d'avis.
            if (etat.current.glisse) etat.current.glisse = false
            else hisser()
          }}
        >
          <Poignee />
          <span className={styles.consigne}>
            Tire
            <small>ou touche Espace</small>
          </span>
        </button>
      </div>

      {finie && (
        <p className={styles.hissee} data-encre="clair" role="status">
          <b>
            <span>Séance</span> <span>hissée</span>
          </b>
          <i>Il te reste à la saisir.</i>
        </p>
      )}
    </div>
  )

  return (
    <>
      <span ref={repere} hidden />
      {page && createPortal(dessin, page)}
    </>
  )
}

function Poignee() {
  return (
    <svg viewBox="0 0 96 76" aria-hidden="true">
      <defs>
        <linearGradient id="poignee-bois" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#ffdf9e" />
          <stop offset=".5" stopColor="#d99a45" />
          <stop offset="1" stopColor="#7d4d18" />
        </linearGradient>
      </defs>
      <path d="M40 0h16v24H40z" fill="#c89a58" />
      <rect x="2" y="20" width="92" height="27" rx="13.5" fill="url(#poignee-bois)" />
      <path
        d="M13 27q35-4 70 0"
        stroke="#fff3d2"
        strokeOpacity=".7"
        strokeWidth="2.5"
        fill="none"
        strokeLinecap="round"
      />
      <path d="M36 18h24v31H36z" fill="#e6c48c" />
      <path d="M36 24h24M36 30h24M36 36h24M36 42h24" stroke="#7a5426" strokeWidth="2" />
      <path d="M42 49l-3 24M48 49v26M54 49l3 24" stroke="#d2a767" strokeWidth="4" strokeLinecap="round" />
    </svg>
  )
}
