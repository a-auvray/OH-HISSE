import { describe, expect, it } from 'vitest'

import { journee, phaseDeLaLune, soleilA } from './astres'
import { lumiere, momentDuJour } from './lumiere'

/** Paris : UTC+1 en hiver, UTC+2 en été. Les heures sont en temps universel : le test vaut dans tout fuseau. */
const utc = (texte: string) => Date.parse(`${texte}Z`)
const minutes = (a: number, b: number) => Math.abs(a - b) / 6e4
const degres = (r: number) => (r * 180) / Math.PI
/** Le soleil tel qu'il est peint : hauteur, et côté (droite positive), en degrés. */
const peint = (instant: number) => {
  const { reference, hausse } = momentDuJour(instant)
  const [x, y, z] = lumiere(reference, hausse).direction
  return { hauteur: degres(Math.asin(y)), cote: degres(Math.atan2(x, z)) }
}
const LOCAL = new Date(utc('2026-12-27T12:00')).getHours() === 13

describe('le soleil d’Ouistreham', () => {
  // Heures des almanachs, à la minute (Open-Meteo donne les mêmes).
  it.each([
    ['27 décembre', '2026-12-27T12:00', '2026-12-27T07:56', '2026-12-27T16:08', 17.4, 126, 234],
    ['21 juin', '2026-06-21T12:00', '2026-06-21T03:55', '2026-06-21T20:10', 64.2, 51, 309],
  ])('se lève et se couche à l’heure le %s', (_, jour, lever, coucher, midi, est, ouest) => {
    const j = journee(utc(jour))
    expect(minutes(j.lever, utc(lever))).toBeLessThan(2)
    expect(minutes(j.coucher, utc(coucher))).toBeLessThan(2)
    // À l'est le matin, plein sud au plus haut, à l'ouest le soir.
    expect(Math.abs(soleilA(j.lever).azimut - est)).toBeLessThan(1)
    expect(Math.abs(soleilA(j.coucher).azimut - ouest)).toBeLessThan(1)
    const haut = soleilA((j.lever + j.coucher) / 2)
    expect(haut.hauteur).toBeCloseTo(midi, 0)
    expect(Math.abs(haut.azimut - 180)).toBeLessThan(1)
  })

  it.runIf(LOCAL)('est peint à sa vraie hauteur en hiver, du bon côté, au plus haut à midi solaire', () => {
    for (const h of ['09:00', '10:00', '11:00', '12:02', '13:00', '14:00', '15:00', '15:40']) {
      const t = utc(`2026-12-27T${h}`)
      expect(Math.abs(peint(t).hauteur - soleilA(t).hauteur)).toBeLessThan(0.7)
    }
    // Face à la mer, donc au nord : l'est est à droite, l'ouest à gauche.
    expect(peint(utc('2026-12-27T08:10')).cote).toBeGreaterThan(25)
    expect(peint(utc('2026-12-27T15:50')).cote).toBeLessThan(-25)
    const midi = peint(utc('2026-12-27T12:02')).hauteur
    expect(midi).toBeGreaterThan(peint(utc('2026-12-27T11:00')).hauteur)
    expect(midi).toBeGreaterThan(peint(utc('2026-12-27T13:00')).hauteur)
  })

  it.runIf(LOCAL)('monte plus haut en été, sans sortir de l’image', () => {
    const ete = peint(utc('2026-06-21T12:03')).hauteur
    expect(ete).toBeGreaterThan(peint(utc('2026-12-27T12:02')).hauteur + 3)
    expect(ete).toBeLessThan(22.5)
    // Bas sur l'horizon, il est juste : 9° à 21 h, quand la nuit est tombée depuis longtemps en hiver.
    const soir = utc('2026-06-21T19:00')
    expect(Math.abs(peint(soir).hauteur - soleilA(soir).hauteur)).toBeLessThan(0.7)
  })
})

describe('la lune', () => {
  it.each([
    ['nouvelle', '2026-12-09T00:52', 0],
    ['premier quartier', '2026-12-17T05:43', 0.25],
    ['pleine', '2026-12-24T01:28', 0.5],
    ['dernier quartier', '2026-12-30T18:59', 0.75],
    ['nouvelle, éclipse du 12 août', '2026-08-12T17:37', 0],
  ])('%s à la date des almanachs', (_, date, phase) => {
    const ecart = Math.abs(phaseDeLaLune(utc(date)) - phase)
    // Un centième de lunaison : sept heures.
    expect(Math.min(ecart, 1 - ecart)).toBeLessThan(0.005)
  })
})
