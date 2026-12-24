import {
  type CSSProperties,
  type PointerEvent as PointerReact,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { createPortal } from 'react-dom'

import { nombre } from '../../../commun/format'
import { useTheme } from '../../contexte'
import styles from './Greement.module.css'

/** Jusqu'où descendre la poignée pour qu'une série compte, en pixels de la main. */
const COURSE = 104
/** Où pend le poids avant la première série, et où il arrive après la dernière (part de la hauteur). */
const BAS = 0.6
const HAUT = 0.15
const POIGNEE = 0.4

interface Ressort {
  x: number
  v: number
}
/** Un pas de ressort amorti : `f` sa vivacité, `z` son amortissement. */
function avancer(r: Ressort, but: number, f: number, z: number, dt: number) {
  r.v += ((but - r.x) * f * f - 2 * z * f * r.v) * dt
  r.x += r.v * dt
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
  hissees,
  hisser,
}: {
  charge: number | null
  externe: boolean
  corps: number | null
  /** La plus grosse charge de la séance : elle donne l'échelle de la fonte. */
  maximum: number
  series: readonly { cle: string; reps: number; type: string | null | undefined }[]
  hissees: number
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
    prise: null as number | null,
    main: 0,
    glisse: false,
    image: 0,
    avant: 0,
  })
  const reveiller = useRef<() => void>(() => undefined)

  useLayoutEffect(() => {
    if (!page) return
    const e = etat.current
    const buts = () => {
      const h = window.innerHeight
      return {
        poids: h * (BAS + (HAUT - BAS) * e.part) - e.main * 0.9,
        poignee: e.finie ? -h * 0.25 : h * POIGNEE + e.main,
      }
    }
    const poser = () => {
      if (poids.current)
        poids.current.style.transform = `translate3d(0,${e.poids.x.toFixed(1)}px,0) rotate(${e.angle.x.toFixed(3)}deg)`
      if (poignee.current) poignee.current.style.transform = `translate3d(0,${e.poignee.x.toFixed(1)}px,0)`
    }
    const pas = (n: number) => {
      e.image = 0
      const but = buts()
      let reste = Math.min(0.05, e.avant ? (n - e.avant) / 1000 : 0.016)
      e.avant = n
      while (reste > 0) {
        const dt = Math.min(0.008, reste)
        reste -= dt
        avancer(e.poids, but.poids, 8.5, 0.52, dt)
        avancer(e.poignee, but.poignee, e.prise === null ? 9 : 30, e.prise === null ? 0.5 : 1, dt)
        avancer(e.angle, 0, 2.6, 0.2, dt)
      }
      poser()
      const bouge =
        e.prise !== null ||
        Math.abs(e.poids.v) + Math.abs(e.poignee.v) > 1.5 ||
        Math.abs(but.poids - e.poids.x) + Math.abs(but.poignee - e.poignee.x) > 0.5 ||
        Math.abs(e.angle.v) + Math.abs(e.angle.x) > 0.02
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

  const [chiffre, unite] = gravure(charge, externe, corps)
  const grosseur = charge ? Math.max(0.68, 0.62 + 0.38 * Math.min(1, charge / maximum)) : 0.86

  const dessin = (
    <div className={styles.greement} data-finie={finie || undefined}>
      <div className={styles.brise}>
        <div ref={poids} className={styles.pendu}>
          <i className={styles.brin} />
          <Fonte chiffre={chiffre} unite={unite} grosseur={grosseur} />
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
        <>
          <div className={styles.pavois} aria-hidden="true">
            <i className={styles.brin} />
            {series.map((s, i) => (
              <span
                key={s.cle}
                data-type={s.type ?? undefined}
                style={{ ['--i' as string]: i, ['--total' as string]: Math.max(7, total) } as CSSProperties}
              >
                <b>{s.reps}</b>
              </span>
            ))}
          </div>
          <p className={styles.hissee} data-encre="clair" role="status">
            <b>
              <span>Séance</span> <span>hissée</span>
            </b>
            <i>Il te reste à la saisir.</i>
          </p>
        </>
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

/** Un vrai poids de fonte de marché : l'anneau, les pans coupés, la charge coulée dans la masse. */
function Fonte({ chiffre, unite, grosseur }: { chiffre: string; unite: string; grosseur: number }) {
  const corps = chiffre.length > 4 ? 46 : chiffre.length > 3 ? 56 : chiffre.length > 2 ? 66 : 80
  return (
    <svg
      className={styles.fonte}
      viewBox="0 0 190 236"
      style={{ ['--grosseur' as string]: grosseur.toFixed(3) }}
      role="img"
      aria-label={`À hisser : ${chiffre} ${unite}`.trim()}
    >
      <defs>
        <linearGradient id="fonte-face" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#8498a1" />
          <stop offset=".5" stopColor="#495b65" />
          <stop offset="1" stopColor="#26343d" />
        </linearGradient>
        <linearGradient id="fonte-dessus" x1="0" x2="1">
          <stop stopColor="#c6d3d5" />
          <stop offset="1" stopColor="#6d818a" />
        </linearGradient>
        <linearGradient id="fonte-ombre" x1="0" x2="1">
          <stop stopColor="#25323b" />
          <stop offset="1" stopColor="#101a22" />
        </linearGradient>
        <linearGradient id="fonte-anneau" x1="0" x2="1">
          <stop stopColor="#e6ecea" />
          <stop offset=".5" stopColor="#8b9ba2" />
          <stop offset="1" stopColor="#35444d" />
        </linearGradient>
      </defs>
      <path
        d="M95 4c-20 0-33 15-33 33s13 34 33 34 33-16 33-34S115 4 95 4Z"
        fill="none"
        stroke="url(#fonte-anneau)"
        strokeWidth="13"
      />
      <path
        d="M69 25q6-13 20-16"
        fill="none"
        stroke="#fff"
        strokeOpacity=".7"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path d="M80 3q15-9 30 0l-2 15q-13-6-26 0Z" fill="#d9b577" />
      <path
        d="M80 7q15-8 30 0M81 12q14-7 28 0M82 17q13-6 26 0"
        stroke="#7a5426"
        strokeWidth="2"
        fill="none"
      />
      <path d="M50 66 140 66 158 82 34 82Z" fill="url(#fonte-dessus)" />
      <path d="M34 82 158 82 171 214 21 214Z" fill="url(#fonte-face)" />
      <path d="M34 82 50 82 41 214 21 214Z" fill="#b4c3c7" opacity=".5" />
      <path d="M142 82 158 82 171 214 151 214Z" fill="url(#fonte-ombre)" />
      <path d="M21 214 171 214 160 230 34 230Z" fill="#121b22" />
      <path d="M34 82H158" stroke="#dfe8e6" strokeWidth="2.5" opacity=".75" />
      <path d="M58 98H134L142 200H50Z" fill="none" stroke="#0d171e" strokeOpacity=".28" strokeWidth="3" />
      <g textAnchor="middle" className={styles.gravure}>
        <text x="96" y="171" fontSize={corps} className={styles.creux}>
          {chiffre}
        </text>
        <text x="96" y="168" fontSize={corps}>
          {chiffre}
        </text>
        <text x="96" y="194" className={styles.unite}>
          {unite}
        </text>
      </g>
    </svg>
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
