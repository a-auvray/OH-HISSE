import { describe, expect, it } from 'vitest'

import { balancer, deriver, endormie, maille } from './chaine'

const PLACES = [250, 340]

describe('La chaîne des séries hissées', () => {
  it('hisse une plaque jusqu’à sa place, sans jamais passer à travers celle d’avant, puis s’endort', () => {
    const mailles = [maille(250), maille(1100)]
    expect(endormie(mailles, PLACES)).toBe(false)
    let haut = Infinity
    let choc = 0
    for (let t = 0; t < 6; t += 1 / 144) {
      choc += balancer(mailles, PLACES, 0, 1 / 144)
      haut = Math.min(haut, mailles[1]!.y.x)
    }
    expect(haut).toBeGreaterThanOrEqual(340)
    // Le poids au-dessus sent le choc.
    expect(choc).toBeGreaterThan(100)
    expect(endormie(mailles, PLACES)).toBe(true)
  })

  it('suit l’inclinaison du poids, chaque plaque après celle qui la porte', () => {
    const mailles = [maille(250), maille(340)]
    for (let i = 0; i < 12; i++) balancer(mailles, PLACES, 8, 1 / 144)
    expect(mailles[0]!.angle.x).toBeGreaterThan(mailles[1]!.angle.x)
    expect(mailles[1]!.angle.x).toBeGreaterThan(0)
  })

  it('décale d’autant plus les plaques qu’elles sont bas', () => {
    const mailles = [maille(0), maille(90)]
    mailles[0]!.angle.x = 5
    mailles[1]!.angle.x = 10
    const [a, b] = deriver(mailles, 0, 100)
    expect(a).toBeCloseTo(-8.7, 1)
    expect(b).toBeCloseTo(-26.1, 1)
  })
})
