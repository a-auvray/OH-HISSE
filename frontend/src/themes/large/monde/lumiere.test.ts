import { describe, expect, it } from 'vitest'

import {
  cielSimple,
  COUCHER,
  enCss,
  heureDeReference,
  hisse,
  LEVER,
  lumiere,
  pasDeRessort,
  phaseDeLaLune,
  tempsQuIlFait,
  ternir,
} from './lumiere'

const luminance = ([r, v, b]: readonly number[]) => 0.2126 * r! + 0.7152 * v! + 0.0722 * b!

describe('la lumière du monde', () => {
  it('suit la lune : presque pleine le 24 décembre 2026, nouvelle le 9', () => {
    expect(Math.abs(phaseDeLaLune(Date.UTC(2026, 11, 24, 12)) - 0.5)).toBeLessThan(0.04)
    const nouvelle = phaseDeLaLune(Date.UTC(2026, 11, 9, 0))
    expect(Math.min(nouvelle, 1 - nouvelle)).toBeLessThan(0.04)
    // Avant la lune de référence, la phase reste entre 0 et 1.
    expect(phaseDeLaLune(0)).toBeGreaterThanOrEqual(0)
  })

  it('cale le ciel sur le lever et le coucher du jour, été comme hiver', () => {
    expect(heureDeReference(LEVER)).toBeCloseTo(LEVER)
    expect(heureDeReference(COUCHER)).toBeCloseTo(COUCHER)
    // 21 juin à Ouistreham : lever vers 5 h 55, coucher vers 22 h 10.
    expect(heureDeReference(5.92, 5.92, 22.17)).toBeCloseTo(LEVER)
    expect(heureDeReference(22.17, 5.92, 22.17)).toBeCloseTo(COUCHER)
    expect(heureDeReference(20, 5.92, 22.17)).toBeLessThan(COUCHER)
    let avant = -1
    for (let h = 0; h < 24; h += 0.25) {
      const r = heureDeReference(h, 5.92, 22.17)
      expect(r).toBeGreaterThanOrEqual(avant)
      avant = r
    }
  })

  it('éclaire midi plus que minuit, et un ciel couvert moins qu’un ciel clair', () => {
    expect(luminance(lumiere(13).couleurs[1]!)).toBeGreaterThan(luminance(lumiere(0).couleurs[1]!) * 4)
    const jour = lumiere(13)
    expect(ternir(jour, 0)).toBe(jour)
    expect(luminance(ternir(jour, 1).couleurs[0]!)).toBeLessThan(luminance(jour.couleurs[0]!))
  })

  it('donne un dégradé de ciel complet, du haut vers le bas', () => {
    const arrets = cielSimple(lumiere(13), 0.62)
    expect(arrets).toHaveLength(6)
    expect(arrets.map((a) => a.y)).toEqual([...arrets.map((a) => a.y)].sort((a, b) => a - b))
    expect(enCss([0, 1, 0])).toBe('rgb(0 255 0)')
  })

  it('traduit le code météo', () => {
    const sec = { pluie: 0, neige: 0, brume: 0, orage: 0 }
    expect(tempsQuIlFait(null)).toEqual(sec)
    expect(tempsQuIlFait(3)).toEqual(sec)
    expect(tempsQuIlFait(45).brume).toBeGreaterThan(0.5)
    expect(tempsQuIlFait(65).pluie).toBeGreaterThan(tempsQuIlFait(61).pluie)
    expect(tempsQuIlFait(75).neige).toBe(1)
    expect(tempsQuIlFait(95).orage).toBe(1)
  })
})

describe('les mouvements', () => {
  it('hisse en deux tractions : part de 0, marque un palier, finit à 1', () => {
    expect(hisse(-1)).toBe(0)
    expect(hisse(2)).toBe(1)
    expect(hisse(0.4)).toBeCloseTo(0.47)
    expect(hisse(0.46)).toBeLessThan(hisse(0.4))
    expect(hisse(0.999)).toBeCloseTo(1, 1)
  })

  it('un ressort arrive à sa place sans la dépasser, et se balance s’il est peu amorti', () => {
    const suivre = (amorti: number) => {
      const r = { x: 0, v: 0 }
      let loin = 0
      for (let i = 0; i < 400; i++) {
        pasDeRessort(r, 1, 6, 0.008, amorti)
        loin = Math.max(loin, r.x)
      }
      return { fin: r.x, loin }
    }
    expect(suivre(1).fin).toBeCloseTo(1, 3)
    expect(suivre(1).loin).toBeLessThan(1.001)
    expect(suivre(0.42).loin).toBeGreaterThan(1.1)
  })
})
