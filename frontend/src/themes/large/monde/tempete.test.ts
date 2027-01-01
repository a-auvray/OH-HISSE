import { describe, expect, it } from 'vitest'

import { dessin, paliers } from './dessins'
import { Orage, REPIT } from './foudre'
import { hauteurDEau, houleA, LAMES } from './houle'
import { Ombres, OMBRES_MAX, rangees, regrouper, type Zone } from './ombres'

/** Un hasard qui se répète d'un test à l'autre. */
function hasard(graine: number) {
  let g = graine
  return () => (g = (g * 16807) % 2147483647) / 2147483647
}

describe('la foudre', () => {
  it('ne fait jamais plus de deux éclats en une seconde, et laisse un répit entre deux coups', () => {
    for (let graine = 1; graine <= 6; graine++) {
      const orage = new Orage(hasard(graine))
      const montees: number[] = []
      let avant = 0
      let monte = false
      // Vingt minutes d'orage, image par image à 120 images par seconde.
      for (let i = 0; i < 20 * 60 * 120; i++) {
        const lueur = orage.avancer(1 / 120)[3]
        if (lueur > avant + 0.02 && !monte) montees.push(i / 120)
        monte = lueur > avant + 0.02
        avant = lueur
      }
      expect(montees.length).toBeGreaterThan(80)
      montees.forEach((t, i) => {
        const suivants = montees.slice(i).filter((s) => s < t + 1).length
        expect(suivants).toBeLessThanOrEqual(2)
      })
      const coups = montees.filter((t, i) => i === 0 || t - montees[i - 1]! > 1)
      coups.slice(1).forEach((t, i) => expect(t - coups[i]!).toBeGreaterThan(REPIT - 0.5))
    }
  })

  it('tombe dans le champ, jamais au milieu du titre', () => {
    const orage = new Orage(hasard(3))
    for (let i = 0; i < 40000; i++) {
      const [azimut, , trait] = orage.avancer(1 / 60, 2)
      if (trait > 0.01) expect(Math.abs(azimut - 2)).toBeGreaterThan(0.45)
      if (trait > 0.01) expect(Math.abs(azimut - 2)).toBeLessThan(0.8)
    }
  })
})

describe('la houle', () => {
  it('soulève la mer de plusieurs mètres, autour du même niveau, sans à-coup', () => {
    let somme = 0
    let haut = -9
    let bas = 9
    let avant = hauteurDEau(houleA(0), 4, 60)
    for (let i = 1; i <= 6000; i++) {
      const y = hauteurDEau(houleA(i / 60), 4, 60)
      expect(Math.abs(y - avant)).toBeLessThan(0.12)
      avant = y
      somme += y
      haut = Math.max(haut, y)
      bas = Math.min(bas, y)
    }
    expect(haut - bas).toBeGreaterThan(2.5)
    expect(haut - bas).toBeLessThan(9)
    expect(Math.abs(somme / 6000)).toBeLessThan(0.35)
  })

  it('se calme en sobre', () => {
    // Autour de son niveau moyen, la lame est deux fois moins haute.
    const [, niveau] = LAMES[0]!
    expect(hauteurDEau(houleA(7, 0.5), 0, 50) - niveau).toBeCloseTo(
      (hauteurDEau(houleA(7), 0, 50) - niveau) / 2,
    )
  })
})

describe('les ombres des textes', () => {
  const zone = (gauche: number, haut: number, sens: 1 | -1 = 1): Zone => ({
    gauche,
    haut,
    droite: gauche + 100,
    bas: haut + 20,
    sens,
  })

  it('rassemble les voisins, jamais deux encres différentes', () => {
    expect(regrouper([zone(0, 0), zone(0, 30), zone(900, 0)])).toHaveLength(2)
    expect(regrouper([zone(0, 0), zone(0, 30, -1)])).toHaveLength(2)
  })

  it('ne recouvre pas un texte de l’autre encre placé entre deux', () => {
    const r = regrouper([zone(0, 0), zone(110, 0, -1), zone(220, 0)], 6)
    expect(r).toHaveLength(3)
  })

  it('range ensemble les onglets d’une ligne, pas ce qui est loin ou plus bas', () => {
    const cadre = (x: number, y: number) => new DOMRect(x, y, 100, 20)
    const r = rangees([cadre(0, 0), cadre(150, 4), cadre(300, 0), cadre(1500, 0), cadre(0, 60), null], 200)
    expect(r).toEqual([[0, 1, 2], [0, 1, 2], [0, 1, 2], [3], [4], []])
  })

  it('tient toujours dans ce que le dessin sait recevoir', () => {
    const partout = Array.from({ length: 60 }, (_, i) => zone((i % 10) * 190, Math.floor(i / 10) * 150))
    expect(regrouper(partout).length).toBeLessThanOrEqual(OMBRES_MAX / 2)
    const ombres = new Ombres()
    ombres.vouloir(partout)
    ombres.vouloir(partout.map((z) => ({ ...z, haut: z.haut + 60, bas: z.bas + 60 })))
    ombres.avancer(0.5, 1, 1920, 940)
    expect(ombres.nombre).toBeLessThanOrEqual(OMBRES_MAX)
  })

  it('s’efface pendant le voyage et quand le texte s’en va', () => {
    const ombres = new Ombres()
    ombres.vouloir([zone(0, 0)])
    ombres.avancer(1, 1, 1920, 940)
    expect(ombres.forces[0]).toBe(1)
    ombres.avancer(1, 0, 1920, 940)
    expect(ombres.forces[0]).toBe(0)
    ombres.vouloir([])
    ombres.avancer(1, 1, 1920, 940)
    expect(ombres.nombre).toBe(0)
  })
})

describe('les versions du dessin', () => {
  it('commence par le lieu d’arrivée et finit par tout, la lune seulement s’il y en a une', () => {
    for (const lieu of ['accueil', 'marine', 'vie-courante', 'streetlifting', 'objectifs', 'inconnu']) {
      const p = paliers(lieu, false)
      expect(p.length).toBeGreaterThan(1)
      expect(p[0]!.length).toBeLessThan(p.at(-1)!.length)
      expect(p[0]).not.toContain('LUNE')
    }
    expect(paliers('marine', true)[0]).toContain('LUNE')
  })

  it('garde l’en-tête en première ligne et ne colle la tempête que si on la demande', () => {
    const calme = dessin(['BOUEE'], null)
    expect(calme.startsWith('#version 300 es\n#define BOUEE\n')).toBe(true)
    expect(calme).not.toContain('#define TEMPETE')
    expect(calme).not.toContain('//@TEMPETE')
    const tempete = dessin([], 'vec3 gros_temps(){}')
    expect(tempete).toContain('#define TEMPETE')
    expect(tempete).toContain('vec3 gros_temps(){}')
  })
})
