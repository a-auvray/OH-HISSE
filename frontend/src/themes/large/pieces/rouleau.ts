/**
 * Le rouleau et le pochoir, sans React : découper un mot dans la plaque, donner son grain à la peinture, et passer le rouleau.
 * Tracé (le contour) : pas encore fait. Peint (le plein) : fait.
 */

const FAMILLE = '"Bricolage Grotesque Variable"'
const POLICE = `800 condensed 100px ${FAMILLE}`
export const BLANC = '#f6f2e7'

/**
 * Où passe l'attache du pochoir, en fraction de la lettre : seulement là où un creux tomberait. Sans elle, le
 * milieu d'un o ne tiendrait pas à la plaque.
 */
const ATTACHES: Readonly<Record<string, number>> = {
  o: 0.5, e: 0.5, é: 0.5, è: 0.5, ê: 0.5, a: 0.47, à: 0.47, â: 0.47, d: 0.42, b: 0.58, p: 0.58, q: 0.42, g: 0.44,
  0: 0.5, 4: 0.52, 6: 0.52, 8: 0.5, 9: 0.48, R: 0.5, P: 0.54, D: 0.52, O: 0.5, Q: 0.5, B: 0.53, A: 0.5,
} // prettier-ignore

/** Une suite au hasard, toujours la même pour une graine : un mot ne change pas de bords d'une fois sur l'autre. */
const alea = (graine: number) => () => ((graine = (graine * 16807) % 2147483647) - 1) / 2147483646
const grainDe = (texte: string) => [...texte].reduce((n, l) => (n * 31 + l.charCodeAt(0)) % 2147483000, 7) + 1

export const immobile = () => document.documentElement.dataset.animations === 'immobile'
export const sobre = () => ['sobre', 'immobile'].includes(document.documentElement.dataset.animations ?? '')

function feuille(large: number, haut: number): [HTMLCanvasElement, CanvasRenderingContext2D | null] {
  const c = document.createElement('canvas')
  c.width = large
  c.height = haut
  return [c, contexte(c)]
}

/** jsdom et les machines sans canvas n'ont rien à dessiner : le vrai texte reste alors visible. */
function contexte(c: HTMLCanvasElement): CanvasRenderingContext2D | null {
  try {
    return typeof CanvasRenderingContext2D === 'undefined' ? null : c.getContext('2d')
  } catch {
    return null
  }
}

let toise: CanvasRenderingContext2D | null | undefined
let prete = false

/** Vrai quand la police est là : avant, le mot découpé aurait la forme d'une autre. */
export const policePrete = () => prete
export async function attendrePolice(): Promise<boolean> {
  try {
    await document.fonts.load(POLICE, 'Force 0')
    prete = true
  } catch {
    // Sans la police, le vrai texte reste affiché.
  }
  return prete
}

/** La largeur d'un mot, en fraction de son corps. Plus petite, la lettre s'élargit : la police a un axe optique. */
export function toiser(texte: string, corps = 100): number {
  toise ??= contexte(document.createElement('canvas'))
  if (!toise) return texte.length * 0.42
  toise.font = `800 condensed ${corps}px ${FAMILLE}`
  return Math.max(0, toise.measureText(texte).width / corps - 0.008 * texte.length)
}

/** Le grain du rouleau, une fois par couleur : des passes, des stries, et l'acier qui revient par points. */
const grains = new Map<string, HTMLCanvasElement>()
export function grain(couleur: string): HTMLCanvasElement {
  const connu = grains.get(couleur)
  if (connu) return connu
  const [c, x] = feuille(900, 420)
  if (!x) return c
  const r = alea(grainDe(couleur))
  x.fillStyle = couleur
  x.fillRect(0, 0, 900, 420)
  for (let i = 0; i < 26; i++) {
    x.fillStyle = r() > 0.5 ? `rgb(255 255 255 / ${r() * 0.035})` : `rgb(3 18 28 / ${r() * 0.05})`
    x.fillRect(0, r() * 420, 900, 8 + r() * 46)
  }
  for (let i = 0; i < 520; i++) {
    x.fillStyle = r() > 0.45 ? `rgb(3 18 28 / ${r() * 0.055})` : `rgb(255 255 255 / ${r() * 0.06})`
    x.fillRect(r() * 900, r() * 420, 40 + r() * 260, 0.6 + r() * 1.4)
  }
  x.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < 240; i++) {
    x.globalAlpha = 0.25 + r() * 0.6
    x.beginPath()
    x.ellipse(r() * 900, r() * 420, 0.5 + r() * 1.7, 0.4 + r(), r() * 3, 0, 7)
    x.fill()
  }
  grains.set(couleur, c)
  return c
}

/** Prépare les grains quand l'appli ne fait rien : le premier coup de rouleau n'attend pas. */
export function preparerLesGrains(couleurs: readonly string[]): void {
  const suite = [...couleurs]
  const plusTard = globalThis.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 60))
  const un = () => {
    const couleur = suite.shift()
    if (!couleur) return
    grain(couleur)
    plusTard(un)
  }
  plusTard(un)
}

export interface Decoupe {
  texte: string
  /** La taille de la lettre, en pixels CSS. */
  corps: number
  couleur: string
  /** L'espace entre les lettres, en part du corps. */
  approche?: number
}

/**
 * Pose une feuille sur son texte et y découpe le mot : le contour s'il est tracé, le plein avec son grain s'il est
 * peint. La boîte du texte fait un corps de haut ; la feuille déborde d'une marge, pour que rien ne soit coupé.
 * Faux si l'on ne peut pas dessiner.
 */
export function decouper(
  sur: HTMLCanvasElement,
  { texte, corps, couleur, approche = -0.008 }: Decoupe,
  peint: boolean,
): boolean {
  const x = contexte(sur)
  if (!x) return false
  const z = Math.max(1, devicePixelRatio || 1)
  const police = `800 condensed ${corps}px ${FAMILLE}`
  const serre = approche * corps
  x.font = police
  const mesure = x.measureText(texte)
  const montant = mesure.fontBoundingBoxAscent ?? corps * 0.93
  const descendant = mesure.fontBoundingBoxDescent ?? corps * 0.27
  const lettres = [...texte].map((l, i) => {
    const large = x.measureText(l).width
    return { l, large, x: x.measureText(texte.slice(0, i + 1)).width + serre * i - large }
  })
  const marge = Math.ceil(corps * 0.09)
  const haut = Math.ceil(corps * 1.1) + marge * 2
  const base = marge + (corps - montant - descendant) / 2 + montant
  const L = Math.ceil((Math.ceil(mesure.width + serre * texte.length) + marge * 2) * z)
  const H = Math.ceil(haut * z)
  sur.width = L
  sur.height = H
  sur.style.width = `${L / z}px`
  sur.style.height = `${H / z}px`
  sur.style.left = sur.style.top = `${-marge}px`

  /** La plaque découpée. En petit, le contour se passe d'attaches : elles le brouilleraient. */
  const forme = (f: CanvasRenderingContext2D) => {
    f.setTransform(z, 0, 0, z, 0, 0)
    f.font = police
    f.fillStyle = '#fff'
    for (const { l, x } of lettres) f.fillText(l, marge + x, base)
    if (peint || corps >= 100) {
      f.globalCompositeOperation = 'destination-out'
      const jour = Math.max(1.5, corps * 0.03)
      for (const { l, x, large } of lettres) {
        const ou = ATTACHES[l]
        if (ou === undefined) continue
        // L'accent n'a pas de creux : l'attache s'arrête sous lui.
        const depuis = /[éèêàâ]/.test(l) ? base - corps * 0.56 : 0
        f.fillRect(marge + x + large * ou - jour / 2, depuis, jour, haut)
      }
    }
    f.setTransform(1, 0, 0, 1, 0, 0)
  }

  if (peint) {
    forme(x)
    x.globalCompositeOperation = 'source-in'
    x.imageSmoothingQuality = 'high'
    const k = Math.max(L / 900, H / 420, 0.95 * z)
    x.drawImage(grain(couleur), 0, 0, 900 * k, 420 * k)
    return true
  }

  const [plaque, p] = feuille(L, H)
  const [dehors, d] = feuille(L, H)
  if (!p || !d) return false
  forme(p)
  // Le contour est ce que le dehors grignote en avançant d'un trait.
  d.fillRect(0, 0, L, H)
  d.globalCompositeOperation = 'destination-out'
  d.drawImage(plaque, 0, 0)
  // En petit, un trait plein boucherait la lettre : elle aurait l'air peinte.
  const trait = Math.max(corps < 64 ? 1 : 1.7, corps * 0.0155) * z
  const pas = corps < 100 ? 12 : 20
  for (let a = 0; a < pas; a++)
    x.drawImage(dehors, Math.cos((a / pas) * 6.2832) * trait, Math.sin((a / pas) * 6.2832) * trait)
  x.globalCompositeOperation = 'destination-in'
  x.drawImage(plaque, 0, 0)
  x.globalCompositeOperation = 'source-in'
  x.fillStyle = couleur
  x.fillRect(0, 0, L, H)
  return true
}

/** Le bord sec du rouleau : combien il dépasse à chaque rangée. Toujours le même pour une même taille. */
function bordSec(haut: number, graine: number): number[] {
  const r = alea(graine)
  const rangs = Math.max(8, Math.min(64, Math.round(haut / 3.2)))
  return Array.from({ length: rangs }, (_, i) => {
    const onde = Math.sin(i * 0.23 + 1) * 0.35 + Math.sin(i * 0.61) * 0.25
    return (onde + (r() - 0.35) * (r() > 0.82 ? 1.9 : 0.55)) * haut * 0.11
  })
}

/** Une bande de peinture aux bords secs, de `g` à `d`, en `clip-path`. */
function bande(g: number, d: number, haut: number, bord: number[]): string {
  const n = bord.length
  const y = (i: number) => ((i / n) * haut).toFixed(1)
  const gauche: string[] = []
  const droite: string[] = []
  bord.forEach((b, i) => {
    const o = bord[n - 1 - i] ?? 0
    gauche.push(`${(g - b).toFixed(1)}px ${y(i)}px`, `${(g - b).toFixed(1)}px ${y(i + 1)}px`)
    droite.push(`${(d + o).toFixed(1)}px ${y(n - i)}px`, `${(d + o).toFixed(1)}px ${y(n - i - 1)}px`)
  })
  return `polygon(${[...gauche, ...droite].join(',')})`
}

export interface Passage {
  /** D'où part la peinture, en pixels depuis la gauche ; elle gagne les deux bouts. */
  de?: number
  duree?: number
  delai?: number
}

/** Un passage de rouleau : ce qu'il y a dans l'élément se découvre derrière un bord sec. */
export function rouler(el: HTMLElement, { de = 0, duree = 320, delai = 0 }: Passage = {}): Animation | null {
  if (immobile() || !el.animate) return null
  if (sobre())
    return el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, delay: delai, fill: 'backwards' })
  const large = el.offsetWidth
  const haut = el.offsetHeight
  if (!large || !haut) return null
  const bord = bordSec(haut, large + Math.round(haut))
  const marge = haut * 0.35
  return el.animate(
    [{ clipPath: bande(de, de, haut, bord) }, { clipPath: bande(-marge, large + marge, haut, bord) }],
    { duration: duree, delay: delai, easing: 'cubic-bezier(.33,1,.68,1)', fill: 'backwards' },
  )
}

/** Un mot qui s'en va : essuyé d'un revers, de gauche à droite. */
export function essuyer(el: HTMLElement, duree = 260): Animation | null {
  if (immobile() || !el.animate) return null
  return el.animate(
    sobre()
      ? [{ opacity: 1 }, { opacity: 0 }]
      : [
          { clipPath: 'inset(-20% -5% -20% -5%)', opacity: 1 },
          { clipPath: 'inset(-20% -5% -20% 105%)', opacity: 0.5 },
        ],
    { duration: duree, easing: 'cubic-bezier(.5,0,.8,.6)', fill: 'forwards' },
  )
}
