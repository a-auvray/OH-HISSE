import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { monde } from './monde'

/** Les images demandées et pas encore peintes, comme le navigateur les tient. */
let attente: Map<number, FrameRequestCallback>
let numero = 0
/** Le monde est unique : son horloge ne recule jamais, même d’un test à l’autre. */
let heure = 1000

/** Une image de l'écran : tout ce qui était demandé est appelé une fois. */
function passer(): void {
  const lot = [...attente.values()]
  attente.clear()
  heure += 16
  for (const f of lot) f(heure)
}

/** Une page avec un texte posé à même le monde, dans le champ. */
function page(): HTMLElement {
  const el = document.createElement('main')
  el.innerHTML = '<h1 data-encre="clair">Marine</h1>'
  document.body.append(el)
  el.querySelector('h1')!.getBoundingClientRect = () => new DOMRect(40, 40, 200, 40)
  return el
}

describe('la boucle du monde', () => {
  let retirer: () => void

  beforeEach(() => {
    attente = new Map()
    vi.spyOn(performance, 'now').mockImplementation(() => heure)
    vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => {
      attente.set(++numero, f)
      return numero
    })
    vi.stubGlobal('cancelAnimationFrame', (n: number) => attente.delete(n))
    // Pas de carte graphique : le shader n'est jamais prêt, l'encre se choisit dans la même image.
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  })

  afterEach(() => {
    retirer()
    monde.liberer()
    document.body.replaceChildren()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  function ouvrir(animation: 'cinema' | 'immobile'): void {
    monde.installer(animation)
    retirer = monde.monter(page(), 'marine')
    monde.aller('marine')
  }

  it('ne demande jamais plus d’une image à la fois tant que la peinture n’est pas prête', () => {
    ouvrir('cinema')
    let pire = 0
    for (let i = 0; i < 400; i++) {
      passer()
      pire = Math.max(pire, attente.size)
    }
    expect(document.querySelector<HTMLElement>('h1')!.dataset.contraste).toBeDefined()
    expect(pire).toBe(1)
    expect(attente.size).toBe(1)
  })

  it('s’arrête quand on quitte le thème', () => {
    ouvrir('cinema')
    for (let i = 0; i < 40; i++) passer()
    monde.liberer()
    expect(attente.size).toBe(0)
    passer()
    expect(attente.size).toBe(0)
  })

  it('se repose quand les animations sont coupées et que rien ne bouge', () => {
    ouvrir('immobile')
    for (let i = 0; i < 60; i++) passer()
    expect(attente.size).toBe(0)
  })

  it('ne se réveille pas sous la main quand les animations sont coupées', () => {
    ouvrir('immobile')
    for (let i = 0; i < 60; i++) passer()
    for (const type of ['pointermove', 'pointerdown'])
      document.body.dispatchEvent(new MouseEvent(type, { clientX: 300, clientY: 200, bubbles: true }))
    expect(attente.size).toBe(0)
  })
})
