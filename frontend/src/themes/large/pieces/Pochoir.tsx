import { type CSSProperties, useEffect, useLayoutEffect, useRef, useState } from 'react'

import { attendrePolice, decouper, policePrete, rouler, sobre } from './rouleau'
import styles from './Pochoir.module.css'

export interface PropsPochoir {
  texte: string
  /** Peint : c'est fait. Sinon le mot est seulement tracé. */
  peint?: boolean
  /** La peinture, et le trait du contour (le même s'il n'est pas donné). Toute couleur CSS, `var(--…)` compris. */
  couleur?: string
  contour?: string
  /**
   * La main est sur le mot tracé, à tant de pixels de son bord gauche : la peinture part de là et le remplit.
   * `null` : elle s'en va, le mot redevient tracé.
   */
  main?: number | null
  /** L'espace entre les lettres, en part du corps : un nombre qu'on lit au vol respire un peu plus. */
  approche?: number
  /** Un autre élément dit déjà ce mot aux lecteurs d'écran (un champ posé dessus). */
  muet?: boolean
  className?: string
  style?: CSSProperties
}

/** En dessous, une valeur qui défile n'a pas le temps de se repeindre : elle change, c'est tout. */
const RAFALE = 220

/**
 * Un mot ou un nombre au pochoir sur l'acier. Tracé, il est à faire ; peint, il est fait, et la peinture se pose au
 * rouleau. La taille est celle de la police (`font-size` en CSS). Le texte reste un vrai texte : il se lit, se
 * copie, et donne la place du mot.
 */
export function Pochoir({
  texte,
  peint = true,
  couleur,
  contour,
  main = null,
  approche = -0.008,
  muet,
  className,
  style,
}: PropsPochoir) {
  const racine = useRef<HTMLSpanElement>(null)
  const trace = useRef<HTMLCanvasElement>(null)
  const plein = useRef<HTMLCanvasElement>(null)
  const [police, setPolice] = useState(policePrete)
  const [pret, setPret] = useState(false)
  const [corps, setCorps] = useState(0)

  useEffect(() => {
    if (police) return
    let ici = true
    void attendrePolice().then((ok) => ici && ok && setPolice(true))
    return () => {
      ici = false
    }
  }, [police])

  // La taille vient du CSS et suit la fenêtre ; un zoom du navigateur la change aussi.
  useLayoutEffect(() => {
    const el = racine.current
    if (!el) return
    const lire = () => setCorps(Number.parseFloat(getComputedStyle(el).fontSize) || 0)
    lire()
    const observateur = new ResizeObserver(lire)
    observateur.observe(el)
    return () => observateur.disconnect()
  }, [])

  // On ne découpe que la feuille qui se voit ; l'autre attend d'être utile. Un nombre peint qui change a besoin des
  // deux : son contour se montre sous le rouleau.
  const faites = useRef({ trace: '', plein: '', textes: 0, texte: '' })
  const survole = main !== null
  useLayoutEffect(() => {
    const el = racine.current
    if (!el || !trace.current || !plein.current || !police || !corps) return
    const f = faites.current
    if (f.texte !== texte) Object.assign(f, { texte, textes: f.textes + 1 })
    const couleurs = getComputedStyle(el)
    const peinture = couleurs.color
    const trait = couleurs.getPropertyValue('--pochoir-contour').trim() || peinture
    const poser = (quoi: 'trace' | 'plein', sur: HTMLCanvasElement, teinte: string) => {
      const cle = `${texte}|${corps}|${teinte}|${approche}`
      if (f[quoi] === cle) return true
      const ok = decouper(sur, { texte, corps, couleur: teinte, approche }, quoi === 'plein')
      f[quoi] = ok ? cle : ''
      return ok
    }
    const contourUtile = !peint || f.textes > 1
    const ok = !contourUtile || poser('trace', trace.current, trait)
    setPret((peint || survole ? poser('plein', plein.current, peinture) : true) && ok)
  }, [texte, corps, police, couleur, contour, approche, peint, survole])

  // Ce qui vient d'être peint, ou repeint avec une autre valeur, passe au rouleau.
  const avant = useRef({ texte, peint, quand: 0 })
  useLayoutEffect(() => {
    const { texte: t, peint: p, quand } = avant.current
    if (t === texte && p === peint) return
    const maintenant = performance.now()
    avant.current = { texte, peint, quand: maintenant }
    if (!peint || !plein.current || (p && maintenant - quand < RAFALE)) return
    rouler(plein.current, { duree: p ? 240 : 340 })
    if (!sobre())
      trace.current?.animate?.([{ opacity: 1 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], p ? 240 : 340)
  }, [texte, peint])

  // La main passe sur un mot tracé : la peinture part d'elle.
  const large = useRef<{ animation: Animation | null; montre: Animation | null } | null>(null)
  useEffect(() => {
    const el = plein.current
    if (!el?.animate || main === null || peint) return
    const montre = el.animate([{ opacity: 1 }, { opacity: 1 }], { duration: 1, fill: 'forwards' })
    const animation = rouler(el, { de: main, duree: Math.max(220, Math.min(480, el.offsetWidth * 0.5)) })
    large.current = { animation, montre }
    return () => {
      montre.cancel()
      if (el.dataset.peint === undefined && !sobre()) {
        // Elle sèche et s'efface : le contour revient.
        const seche = el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, easing: 'ease-out' })
        seche.onfinish = () => animation?.cancel()
      } else animation?.cancel()
    }
  }, [main, peint])

  return (
    <span
      ref={racine}
      className={className ? `${styles.pochoir} ${className}` : styles.pochoir}
      data-peint={peint || undefined}
      data-pret={pret || undefined}
      style={
        {
          letterSpacing: `${approche}em`,
          ...style,
          ...(couleur && { '--pochoir-couleur': couleur }),
          ...(contour && { '--pochoir-contour': contour }),
        } as CSSProperties
      }
    >
      <span className={styles.texte} aria-hidden={muet || undefined}>
        {texte}
      </span>
      <canvas ref={trace} className={styles.trace} aria-hidden="true" />
      <canvas ref={plein} className={styles.plein} aria-hidden="true" data-peint={peint || undefined} />
    </span>
  )
}
