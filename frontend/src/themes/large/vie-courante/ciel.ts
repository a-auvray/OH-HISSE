import { borne } from '../monde/lumiere'

/*
 * Ce que la page Vie courante lit dans le ciel : combien il faut assourdir le monde pour qu'on lise dessus.
 * Du calcul pur, testé.
 */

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
