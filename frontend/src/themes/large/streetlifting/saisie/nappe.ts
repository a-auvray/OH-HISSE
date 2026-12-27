/** La nappe de peinture du grand rouleau : plus large que l'écran, ses deux bords secs. */
import { grain } from '../../pieces/rouleau'

let forme: HTMLCanvasElement | null = null

/** Sa découpe, quatre cents bandes : une fois par taille de fenêtre. */
function formeDe(L: number, H: number): HTMLCanvasElement | null {
  if (forme?.width === L && forme.height === H) return forme
  const c = document.createElement('canvas')
  c.width = L
  c.height = H
  const x = typeof CanvasRenderingContext2D === 'undefined' ? null : c.getContext('2d')
  if (!x) return null
  let graine = 41
  const r = () => (graine = (graine * 16807) % 2147483647) / 2147483647
  const rangs = Math.round(H / 2.2)
  const sec = (i: number, phase: number) =>
    (Math.sin(i * 0.031 + phase) * 1.1 +
      Math.sin(i * 0.083 + phase * 2) * 0.5 +
      1.7 +
      (r() > 0.86 ? r() * 1.8 : r() * 0.45)) *
    L *
    0.014
  for (let i = 0; i < rangs; i++) {
    const g = sec(i, 4)
    x.fillRect(g, (i * H) / rangs, L - g - sec(i, 1), H / rangs + 0.7)
  }
  return (forme = c)
}

/** Une nappe de cette couleur, à la mesure du calque. Vide si l'on ne peut pas dessiner. */
export function nappeDe(calque: HTMLElement): HTMLCanvasElement | null {
  const L = Math.round((calque.offsetWidth * 1.4) / 1.5)
  const H = Math.round(calque.offsetHeight / 1.5)
  const decoupe = L && H ? formeDe(L, H) : null
  if (!decoupe) return null
  const nappe = document.createElement('canvas')
  nappe.width = L
  nappe.height = H
  const x = nappe.getContext('2d')
  if (!x) return null
  x.drawImage(decoupe, 0, 0)
  x.globalCompositeOperation = 'source-in'
  x.drawImage(grain(getComputedStyle(calque).color), 0, 0, L, H)
  return nappe
}
