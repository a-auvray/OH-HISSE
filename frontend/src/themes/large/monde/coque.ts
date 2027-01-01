import { lisse } from './lumiere'

/*
 * Ce qui est peint sur la coque : le nom du navire, à l'arrière, et les marques de tirant d'eau à l'étrave.
 * Une seule planche de pochoirs, découpée une fois, que le shader pose sur les tôles.
 */

/** La place du nom sur la coque, en hauteurs de coque depuis l'étrave (navire() dans monde.frag). */
export const NOM = { gauche: -5.06, droite: -3.18, bas: 0.33, haut: 0.8 } as const
/** Les tirants d'eau, du plus bas au plus haut. */
export const MARQUES = ['6', '8', '4M', '2', '4', '6', '8', '5M', '2', '4', '6', '8'] as const

const LARGE = 1536
const HAUT = 512
/** Le nom occupe les trois quarts du haut, les marques une bande dessous. */
const NOM_HAUT = 384
const POLICE = '"Bricolage Grotesque Variable"'

/** Où passe l'attache du pochoir, en fraction de la lettre. */
const ATTACHES: Readonly<Record<string, number>> = { O: 0.5, H: 0.5, S: 0.5, E: 0.42 }

/**
 * La caméra ne va pas droit à l'étrave : elle longe d'abord le navire par l'arrière, et son nom défile. `x` : où en
 * est le trajet, de 0 (l'accueil) à 1 (à couple, le nom est sorti du champ). Rend l'avance de la coque à l'écran.
 */
export function passage(x: number): number {
  return 3.4 * lisse(0.3, 0.8, x) * lisse(0, 0.26, 1 - x)
}

/** Découpe la planche. Rien (null) sur une machine sans canvas : la coque reste nue. */
export function planche(): HTMLCanvasElement | null {
  const toile = document.createElement('canvas')
  toile.width = LARGE
  toile.height = HAUT
  let c: CanvasRenderingContext2D | null = null
  try {
    c = toile.getContext('2d')
  } catch {
    return null
  }
  if (!c) return null
  c.fillStyle = '#fff'
  c.textBaseline = 'alphabetic'

  const mot = 'OH HISSE'
  c.font = `800 condensed 400px ${POLICE}`
  const m = c.measureText(mot)
  const capitale = c.measureText('H').actualBoundingBoxAscent || 280
  c.save()
  // Les lettres vont d'un bord à l'autre de leur place : le shader leur rend leurs proportions.
  c.scale((LARGE - 24) / Math.max(1, m.width), (NOM_HAUT - 24) / capitale)
  c.translate(12 / ((LARGE - 24) / Math.max(1, m.width)), capitale * 1.03)
  c.fillText(mot, 0, 0)
  c.globalCompositeOperation = 'destination-out'
  let x = 0
  for (const lettre of mot) {
    const large = c.measureText(lettre).width
    const attache = ATTACHES[lettre]
    if (attache) c.fillRect(x + large * attache - 7, -capitale * 1.1, 14, capitale * 1.25)
    x += large
  }
  c.restore()

  const case_ = LARGE / MARQUES.length
  c.font = `800 condensed 118px ${POLICE}`
  c.textAlign = 'center'
  MARQUES.forEach((marque, i) => {
    c.fillText(marque, (i + 0.5) * case_, HAUT - 22, case_ - 8)
    if (marque.length === 1) c.clearRect((i + 0.5) * case_ - 3, NOM_HAUT, 6, HAUT - NOM_HAUT)
  })
  return toile
}

/** Attend la police : avant elle, le nom aurait la forme d'une autre. */
export async function attendrePlanche(): Promise<HTMLCanvasElement | null> {
  try {
    await document.fonts?.load(`800 condensed 100px ${POLICE}`, 'OH HISSE 0')
  } catch {
    return null
  }
  return planche()
}
