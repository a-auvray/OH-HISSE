import { describe, expect, it } from 'vitest'

import {
  BULLES,
  largeurDuSillage,
  Main,
  rayonDuRond,
  type Regard,
  resteDuRond,
  resteDuSillage,
  RONDS,
  SILLAGE,
  surLEau,
} from './main'
import FRAGMENT from './monde.frag?raw'

const DEVANT: Regard = { camera: [0, 0.1, 0], x: 0 }
const HORIZON = -Math.tan(0.1) / 0.83
const PIEDS = {
  bouee: [0.9, -0.18, -0.16],
  navire: [-0.7, -0.15, -0.14],
  lampe: null,
} as const
const IMAGE = 1 / 144

/** Fait passer la main d'un point à l'autre, image par image. */
function glisser(
  main: Main,
  de: [number, number],
  a: [number, number],
  duree: number,
  milieu: 'eau' | 'fond' | 'coque' = 'eau',
  pieds: Parameters<Main['avancer']>[3] = PIEDS,
): void {
  const n = Math.round(duree / IMAGE)
  for (let i = 0; i <= n; i++) {
    main.passer(de[0] + ((a[0] - de[0]) * i) / n, de[1] + ((a[1] - de[1]) * i) / n)
    main.avancer(IMAGE, milieu, DEVANT, pieds)
  }
}

/** Laisse le monde s'apaiser ; rend le nombre de secondes qu'il lui a fallu. */
function attendre(main: Main, milieu: 'eau' | 'fond' | 'coque' = 'eau'): number {
  let t = 0
  while (main.avancer(IMAGE, milieu, DEVANT, PIEDS) && t < 30) t += IMAGE
  return t
}

describe('un point de l’écran posé sur l’eau', () => {
  it('n’existe pas dans le ciel ni au ras de l’horizon', () => {
    expect(surLEau(0, 0.2, DEVANT)).toBeNull()
    expect(surLEau(0, HORIZON - 0.001, DEVANT)).toBeNull()
  })

  it('est d’autant plus près qu’il est bas', () => {
    const loin = surLEau(0, HORIZON - 0.05, DEVANT)!
    const pres = surLEau(0, HORIZON - 0.3, DEVANT)!
    expect(loin[0]).toBeCloseTo(0)
    expect(loin[1]).toBeGreaterThan(pres[1])
    expect(pres[2]).toBeCloseTo(Math.hypot(pres[0], pres[1]))
  })

  it('tourne avec la caméra, à la même distance', () => {
    const droit = surLEau(0.3, -0.35, DEVANT)!
    const tourne = surLEau(0.3, -0.35, { camera: [1.2, 0.1, 0], x: 0 })!
    expect(tourne[2]).toBeCloseTo(droit[2])
    expect(tourne[0]).not.toBeCloseTo(droit[0])
  })
})

describe('ce que la main laisse', () => {
  it('le sillage s’élargit et s’éteint', () => {
    expect(largeurDuSillage(10, 1)).toBeGreaterThan(largeurDuSillage(10, 0.1) * 3)
    expect(resteDuSillage(0)).toBe(1)
    expect(resteDuSillage(0.5)).toBeGreaterThan(resteDuSillage(1.2))
    expect(resteDuSillage(2)).toBe(0)
  })

  it('un rond part de la main, grandit et meurt', () => {
    expect(rayonDuRond(10, 0)).toBe(0)
    expect(rayonDuRond(10, 2)).toBeGreaterThan(rayonDuRond(10, 1))
    expect(resteDuRond(0.2)).toBeGreaterThan(resteDuRond(1.5))
    expect(resteDuRond(4)).toBe(0)
  })

  it('tient dans les tableaux du shader', () => {
    expect(FRAGMENT).toContain(`uSi[${SILLAGE}]`)
    expect(FRAGMENT).toContain(`uRo[${RONDS}]`)
    expect(FRAGMENT).toContain(`uVa[${RONDS}]`)
    expect(FRAGMENT).toContain(`uBu[${BULLES}]`)
    const main = new Main()
    for (let i = 0; i < 12; i++) {
      main.appuyer(0, -0.3, 'eau', DEVANT)
      main.appuyer(0, -0.3, 'fond', DEVANT)
      glisser(main, [-0.5, -0.3], [0.5, -0.4], 0.4)
    }
    const [sillage, ronds, bulles] = main.reponse.nombres
    expect(sillage).toBeLessThanOrEqual(SILLAGE)
    expect(ronds).toBeLessThanOrEqual(RONDS)
    expect(bulles).toBeLessThanOrEqual(BULLES)
  })
})

describe('la main', () => {
  it('fait sentir la vague au navire, bien moins qu’à la bouée', () => {
    const main = new Main()
    const x = PIEDS.navire[0]
    let pire = 0
    glisser(main, [x + 0.2, -0.15], [x - 0.1, -0.15], 0.5)
    for (let i = 0; i < 200; i++) {
      main.avancer(IMAGE, 'eau', DEVANT, PIEDS)
      pire = Math.max(pire, Math.abs(main.reponse.balance[1]))
    }
    expect(pire).toBeGreaterThan(0.002)
    expect(pire).toBeLessThan(0.05)
  })

  it('fait pencher la bouée, jamais plus de quelques degrés, puis la laisse se redresser', () => {
    const main = new Main()
    const x = PIEDS.bouee[0]
    let pire = 0
    for (let i = 0; i < 6; i++) {
      glisser(main, [x - 0.2, -0.19], [x + 0.1, -0.17], 0.3)
      pire = Math.max(pire, Math.abs(main.reponse.balance[0]))
    }
    for (let i = 0; i < 1200; i++) {
      main.avancer(IMAGE, 'eau', DEVANT, PIEDS)
      pire = Math.max(pire, Math.abs(main.reponse.balance[0]))
    }
    expect(pire).toBeGreaterThan(0.002)
    expect(pire).toBeLessThan(0.14)
    expect(main.reponse.balance[0]).toBe(0)
    expect(main.vivant).toBe(false)
  })

  it('ne coûte rien tant qu’elle n’a pas bougé', () => {
    const main = new Main()
    expect(main.avancer(IMAGE, 'eau', DEVANT, PIEDS)).toBe(false)
    expect(main.reponse.nombres).toEqual([0, 0, 0])
    expect(main.reponse.main[2]).toBe(0)
  })

  it('est suivie avec un léger retard, puis rejointe', () => {
    const main = new Main()
    main.passer(0, 0)
    main.avancer(IMAGE, 'coque', DEVANT, PIEDS)
    main.passer(0.5, 0)
    main.avancer(IMAGE, 'coque', DEVANT, PIEDS)
    expect(main.reponse.main[0]).toBeLessThan(0.1)
    for (let i = 0; i < 100; i++) main.avancer(IMAGE, 'coque', DEVANT, PIEDS)
    expect(main.reponse.main[0]).toBeCloseTo(0.5, 2)
    expect(main.reponse.main[2]).toBeGreaterThan(0.95)
  })

  it('ouvre un sillage dans l’eau, pas ailleurs', () => {
    const main = new Main()
    glisser(main, [-0.5, -0.3], [0.5, -0.3], 0.5)
    expect(main.reponse.nombres[0]).toBeGreaterThan(8)
    const sec = new Main()
    glisser(sec, [-0.5, -0.3], [0.5, -0.3], 0.5, 'coque')
    expect(sec.reponse.nombres[0]).toBe(0)
  })

  it('fait des ronds dans l’eau, des bulles au fond, rien sur l’acier', () => {
    const main = new Main()
    main.appuyer(0, -0.3, 'eau', DEVANT)
    main.avancer(IMAGE, 'eau', DEVANT, PIEDS)
    expect(main.reponse.nombres).toEqual([0, 1, 0])
    main.appuyer(0, -0.3, 'fond', DEVANT)
    main.appuyer(0, -0.3, 'coque', DEVANT)
    main.avancer(IMAGE, 'fond', DEVANT, PIEDS)
    expect(main.reponse.nombres).toEqual([0, 1, 1])
  })

  it('fait danser la bouée quand la vague l’atteint, puis tout se calme et s’arrête', () => {
    const main = new Main()
    main.appuyer(0.86, -0.17, 'eau', DEVANT)
    let fort = 0
    for (let i = 0; i < 200; i++) {
      main.avancer(IMAGE, 'eau', DEVANT, PIEDS)
      fort = Math.max(fort, Math.abs(main.reponse.balance[0]))
    }
    expect(fort).toBeGreaterThan(0.01)
    expect(fort).toBeLessThan(0.4)
    expect(attendre(main)).toBeLessThan(12)
    expect(main.vivant).toBe(false)
    expect(main.reponse.balance).toEqual([0, 0, 0])
    expect(main.reponse.main[2]).toBe(0)
  })

  it('balance la lampe quand elle passe tout près, pas de loin', () => {
    const lampe = [0.36, -0.23] as const
    const pres = new Main()
    glisser(pres, [0.2, -0.23], [0.5, -0.23], 0.25, 'fond', { ...PIEDS, lampe })
    const loin = new Main()
    glisser(loin, [-0.8, 0.2], [-0.4, 0.2], 0.25, 'fond', { ...PIEDS, lampe })
    for (let i = 0; i < 30; i++) {
      pres.avancer(IMAGE, 'fond', DEVANT, { ...PIEDS, lampe })
      loin.avancer(IMAGE, 'fond', DEVANT, { ...PIEDS, lampe })
    }
    expect(Math.abs(pres.reponse.lampe)).toBeGreaterThan(0.004)
    // Jamais jusqu'au nombre écrit à côté d'elle.
    expect(Math.abs(pres.reponse.lampe)).toBeLessThanOrEqual(0.016)
    expect(loin.reponse.lampe).toBe(0)
  })

  it('oublie tout d’un coup quand les animations sont coupées', () => {
    const main = new Main()
    main.appuyer(0, -0.3, 'eau', DEVANT)
    glisser(main, [-0.5, -0.3], [0.5, -0.3], 0.3)
    main.oublier()
    expect(main.vivant).toBe(false)
    expect(main.reponse.nombres).toEqual([0, 0, 0])
  })
})
