import type { PointerEvent as PointerReact } from 'react'

/** Ce qui se clique, s'écrit ou se manie : la main posée dessus n'attrape pas la page. */
const OCCUPE = [
  'a, button, input, textarea, select, label, summary, option, canvas, video, audio, iframe',
  '[role="button"], [role="slider"], [role="radio"], [role="tab"], [role="menu"], [role="listbox"]',
  '[role="dialog"], [contenteditable], [draggable="true"], [data-panneau], .maplibregl-map',
].join(', ')

/** Ce qui est ouvert par-dessus la page : on le referme d'abord. */
const OUVERT = '[role="dialog"], [aria-modal="true"], [data-panneau]'

/** À plus de ces pixels de sa place, une page est encore en voyage. */
const LOIN = 60

/** La main est sur l'ascenseur, pas sur la page. */
function surAscenseur(el: Element, x: number, y: number): boolean {
  if (el.scrollHeight <= el.clientHeight && el.scrollWidth <= el.clientWidth) return false
  const r = el.getBoundingClientRect()
  return x > r.left + el.clientLeft + el.clientWidth || y > r.top + el.clientTop + el.clientHeight
}

/** La page glisse encore : un bouton qui passe sous la main n'est pas visé, c'est la page qu'on rattrape. */
function enChemin(page: HTMLElement): boolean {
  const { left, top } = page.getBoundingClientRect()
  return Math.max(Math.abs(left), Math.abs(top)) > LOIN
}

/**
 * L'endroit est-il vide ? Une corde, une marée, une réglette ou un mois qu'on colorie déclarent leur geste au
 * navigateur (`touch-action`) : c'est à cela qu'on les reconnaît, sans en tenir la liste.
 */
export function estVide(e: PointerReact): boolean {
  const racine = e.currentTarget as HTMLElement
  const cible = e.target as Element
  // Un menu ou une étoffe dessinés ailleurs (portail) font remonter leurs gestes jusqu'ici.
  if (!racine.contains(cible) || document.querySelector(OUVERT)) return false
  if (enChemin(racine)) return true
  if (cible.closest(OCCUPE)) return false
  for (let el: Element | null = cible; el && el !== racine; el = el.parentElement) {
    if (surAscenseur(el, e.clientX, e.clientY)) return false
    if (el.hasAttribute('data-zone')) continue
    const geste = getComputedStyle(el).touchAction
    if (geste && geste !== 'auto' && geste !== 'manipulation') return false
  }
  return true
}
