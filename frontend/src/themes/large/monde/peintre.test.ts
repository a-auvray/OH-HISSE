import { afterEach, describe, expect, it, vi } from 'vitest'

import { Peintre } from './peintre'

/** Un peintre prêt à peindre dans une fenêtre de cette largeur, sans carte graphique. */
function peintre(largeur: number): Peintre {
  fenetre(largeur)
  const p = new Peintre(
    () => {},
    () => {},
  )
  Object.assign(p, { gl: {} })
  p.taille()
  return p
}

function fenetre(largeur: number): void {
  vi.stubGlobal('innerWidth', largeur)
  vi.stubGlobal('innerHeight', 940)
}

/** La fenêtre change, et la toile est recalée avant l'image suivante. */
function agrandir(p: Peintre, largeur: number): number {
  fenetre(largeur)
  p.taille()
  return p.toile.width
}

describe('la définition de la toile', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('garde ce que la machine sait faire quand une petite fenêtre est agrandie', () => {
    const p = peintre(1920)
    p.qualite(1.34)
    p.taille()
    expect(p.toile.width).toBe(1920)
    agrandir(p, 500)
    // Une bonne carte, dans la petite fenêtre : rien à gagner, rien à oublier.
    for (let i = 0; i < 4; i++) p.qualite(1.34)
    expect(agrandir(p, 1920)).toBe(1920)
  })

  it('repart du départ si la machine a peiné dans la petite fenêtre', () => {
    const p = peintre(500)
    p.qualite(0.84)
    p.taille()
    expect(p.toile.width).toBe(500)
    expect(agrandir(p, 1920)).toBe(1440)
  })

  it('n’oublie pas une machine lente quand la fenêtre se rétrécit puis revient', () => {
    const p = peintre(1920)
    p.qualite(0.7)
    p.taille()
    expect(p.toile.width).toBe(1008)
    agrandir(p, 500)
    expect(agrandir(p, 1920)).toBe(1008)
  })
})
