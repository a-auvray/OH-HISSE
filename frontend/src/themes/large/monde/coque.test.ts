import { describe, expect, it } from 'vitest'

import { cadrageDe } from '../cadrages'
import { MARQUES, NOM, passage } from './coque'
import FRAGMENT from './monde.frag?raw'

/** La coque à couple : une hauteur de coque vaut 1,25 hauteur d'écran (monde.ts). */
const TAILLE = 1.25
/** Le plus large des écrans : 21/9. */
const LARGE = 3440 / 1440 / 2

describe('le nom du navire', () => {
  it('n’est derrière aucune page une fois posée', () => {
    for (const page of ['', '/seance-du-jour', '/saisie', '/analyse']) {
      const [x] = cadrageDe(`/streetlifting${page}`).coque!
      expect(x + NOM.droite * TAILLE, page).toBeLessThan(-LARGE)
    }
    // Les succès sont peints à la poupe (PageSucces).
    expect(2.6 + NOM.droite * TAILLE).toBeLessThan(-LARGE)
  })

  it('passe pendant le voyage : la coque n’avance ni au départ ni à l’arrivée', () => {
    expect(passage(-0.4)).toBe(0)
    expect(passage(0)).toBe(0)
    expect(passage(1)).toBe(0)
    expect(passage(0.65)).toBeGreaterThan(1)
  })

  it('est peint là où le shader le pose', () => {
    expect(FRAGMENT).toContain(`q-vec2(${NOM.gauche},.33))/vec2(1.88,.47)`)
    expect(NOM.droite - NOM.gauche).toBeCloseTo(1.88)
    expect(NOM.haut - NOM.bas).toBeCloseTo(0.47)
    expect(FRAGMENT).toContain(`r0<${MARQUES.length}.`)
  })
})
