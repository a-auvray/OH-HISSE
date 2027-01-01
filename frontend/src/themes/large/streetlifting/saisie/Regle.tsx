import { type PointerEvent, useLayoutEffect, useMemo, useRef } from 'react'

import { ecrire, type Nombre } from './ecriture'
import { graduations } from './miseEnPage'
import styles from './Saisie.module.css'

/** Le temps de voir la valeur se peindre. */
const ELAN = 170

const LARGEURS: Record<Nombre, [number, number]> = {
  lest: [44, 77],
  reps: [44, 84],
  duree: [44, 84],
  series: [48, 104],
  effort: [48, 104],
}

/**
 * La réglette peinte sous le nombre actif, pour la souris et le doigt : on touche une valeur, ou on glisse. Elle
 * ne bouge pas tant qu'on reste sur le même nombre. Au clavier, le nombre se tape ou se pousse avec les flèches.
 */
export function Regle({
  nombre,
  valeur,
  u,
  large,
  mettre,
  suivre,
}: {
  nombre: Nombre
  valeur: number | null
  u: number
  large: number
  mettre: (valeur: number) => void
  /** Le nombre n'était pas encore dit : un simple appui le dit, et on passe au suivant. */
  suivre: (() => void) | null
}) {
  const [mini, plein] = LARGEURS[nombre]
  const pas = Math.max(mini, plein * u)
  const place = Math.max(8, Math.floor(large / pas))
  // Les graduations restent en place tant que la valeur y est.
  const gelees = useRef<number[]>([])
  const liste = useMemo(() => {
    const avant = gelees.current
    const dedans =
      avant.length > 0 &&
      avant.length <= place &&
      valeur !== null &&
      valeur >= (avant[0] ?? 0) &&
      valeur <= (avant.at(-1) ?? 0)
    if (!dedans) gelees.current = graduations(nombre, valeur, Math.min(23, place)).slice(0, place)
    return gelees.current
  }, [nombre, valeur, place])

  const rang = (() => {
    if (valeur === null) return null
    const i = liste.findIndex((n) => n >= valeur)
    const a = liste[i - 1]
    const b = liste[i]
    if (i < 0 || b === undefined) return liste.length - 1
    return b === valeur || a === undefined ? i : i - 1 + (valeur - a) / (b - a)
  })()

  // À l'ouverture, la valeur du moment est juste sous le nombre qu'elle règle.
  const el = useRef<HTMLDivElement>(null)
  const depart = useRef(rang)
  useLayoutEffect(() => {
    const regle = el.current
    const chiffre = regle?.parentElement?.querySelector<HTMLElement>('[data-ici]')
    if (!regle || !chiffre) return
    const cadre = regle.parentElement!.getBoundingClientRect()
    const c = chiffre.getBoundingClientRect()
    const x = c.left + c.width / 2 - cadre.left - ((depart.current ?? 0) + 0.5) * pas
    regle.style.marginLeft = `${Math.max(0, Math.min(cadre.width - liste.length * pas, x))}px`
    // La règle se pose une fois : elle ne suit pas les chiffres qui s'élargissent.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pas, large])

  const aDire = useRef(!!suivre)
  const suite = useRef(suivre)
  useLayoutEffect(() => {
    suite.current = suivre
  })
  const prise = useRef<{ x: number; glisse: boolean } | null>(null)
  const lire = (e: PointerEvent) => {
    const x = e.clientX - el.current!.getBoundingClientRect().left
    return liste[Math.max(0, Math.min(liste.length - 1, Math.floor(x / pas)))]
  }
  const poser = (e: PointerEvent) => {
    const v = lire(e)
    if (v !== undefined) mettre(v)
  }
  return (
    <div
      ref={el}
      className={styles.regle}
      aria-hidden="true"
      onPointerDown={(e) => {
        if (e.button !== 0) return
        // Le nombre garde le clavier.
        e.preventDefault()
        el.current?.setPointerCapture?.(e.pointerId)
        prise.current = { x: e.clientX, glisse: false }
        poser(e)
      }}
      onPointerMove={(e) => {
        const p = prise.current
        if (!p) return
        if (Math.abs(e.clientX - p.x) > pas * 0.6) p.glisse = true
        if (p.glisse && lire(e) !== valeur) poser(e)
      }}
      onPointerUp={() => {
        const p = prise.current
        prise.current = null
        if (p && !p.glisse && aDire.current) setTimeout(() => suite.current?.(), ELAN)
        aDire.current = false
      }}
      onPointerCancel={() => (prise.current = null)}
    >
      {liste.map((n) => (
        <span
          key={n}
          className={styles.cran}
          data-demi={(nombre === 'lest' && n % 5 !== 0) || (nombre === 'effort' && n % 1 !== 0) || undefined}
          data-la={n === valeur || undefined}
          style={{ width: pas }}
        >
          {ecrire(n)}
        </span>
      ))}
      {rang !== null && (
        <i className={styles.feu} style={{ transform: `translateX(${((rang + 0.5) * pas).toFixed(1)}px)` }} />
      )}
    </div>
  )
}
