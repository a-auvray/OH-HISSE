import type { Conditions } from '../../../api/types'
import { borne, COUCHER, heureDeReference, LEVER, lumiere } from '../monde/lumiere'

/*
 * Ce que la page Vie courante lit dans le ciel : où est l'astre, pour lui passer l'anneau de la
 * récupération, et combien il faut assourdir le monde pour qu'on lise dessus. Du calcul pur, testé.
 */

/** Une place à l'écran, en hauteurs d'écran : `x` depuis le milieu, `y` depuis le haut. */
export interface Place {
  x: number
  y: number
  /** L'astre est là. Sinon l'anneau attend à sa place de repos, vide. */
  astre: boolean
}

/** Là où l'anneau attend quand l'astre est sous l'horizon, ou si bas qu'il passerait derrière l'écart. */
export const REPOS: Place = { x: 0.495, y: 0.258, astre: false }
const TROP_BAS = 0.41
/** La caméra de Vie courante (monde.ts) : son assiette, son écart à l'azimut de l'astre, sa focale. */
const ASSIETTE = 0.165
const ECART = 0.4
const FOCALE = 0.83

const heures = (d: Date) => d.getHours() + d.getMinutes() / 60

/** Où est le soleil ou la lune sur la page, à cet instant. */
export function placeDeLAstre(instant: number, soleil: Conditions['soleil'] = []): Place {
  const date = new Date(instant)
  const jour = soleil.find((s) => new Date(s.lever).toDateString() === date.toDateString())
  const L = lumiere(
    heureDeReference(
      heures(date),
      jour ? heures(new Date(jour.lever)) : LEVER,
      jour ? heures(new Date(jour.coucher)) : COUCHER,
    ),
  )
  const [sx, sy, sz] = L.direction
  const lacet = L.azimut - ECART
  const x = sx * Math.cos(lacet) - sz * Math.sin(lacet)
  const z1 = sx * Math.sin(lacet) + sz * Math.cos(lacet)
  const y = sy * Math.cos(ASSIETTE) - z1 * Math.sin(ASSIETTE)
  const z = sy * Math.sin(ASSIETTE) + z1 * Math.cos(ASSIETTE)
  const place = { x: x / z / FOCALE, y: 0.5 - y / z / FOCALE, astre: true }
  return place.y > TROP_BAS ? REPOS : place
}

/** La luminance d'une couleur CSS `rgb(r, g, b)` ou `#rrggbb`. */
export function luminance(couleur: string): number {
  const hexa = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(couleur.trim())
  const [r = 0, v = 0, b = 0] = hexa
    ? hexa.slice(1).map((c) => parseInt(c, 16))
    : (couleur.match(/[\d.]+/g) ?? []).map(Number)
  const l = (c: number) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4)
  return 0.2126 * l(r) + 0.7152 * l(v) + 0.0722 * l(b)
}

/** Au-dessus, le ciel est assez clair pour une encre sombre, et le monde reste à nu. */
const PLEIN_JOUR = 0.42
/** Ce que l'encre claire supporte derrière elle. */
const FOND_VOULU = 0.12

/**
 * L'épaisseur du voile. En plein jour et la nuit, rien : le ciel est franc, une des deux encres se lit
 * très bien. À l'aube et au crépuscule il est entre les deux, et aucune ne passe : on l'assourdit.
 */
export function voileDuCiel(milieu: number, horizon: number): number {
  if (milieu >= PLEIN_JOUR || horizon <= FOND_VOULU) return 0
  return borne((1 - FOND_VOULU / horizon) / 0.82, 0, 0.86)
}
