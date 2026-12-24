import { describe, expect, it } from 'vitest'

import type { Conditions } from '../../../api/types'
import {
  courbeDeMaree,
  direFenetre,
  ecrireDuree,
  espacer,
  faitNuit,
  fenetreVerte,
  hauteurA,
  HEURE,
  lireA,
  ms,
  nomDuJour,
  pourLeMonde,
} from './temps'

const h = (heure: number, plus: object = {}) => ({
  instant: `2026-11-23T${String(heure).padStart(2, '0')}:00:00+01:00`,
  danger: 'rouge',
  ...plus,
})
const a = (heure: number, minute = 0) => ms(h(0).instant) + heure * HEURE + minute * 6e4

const CONDITIONS = {
  maintenant: { instant: h(7).instant.replace(':00:00+', ':40:00+'), vent_kmh: 12, hauteur_eau_m: 3 },
  danger: { niveau: 'rouge', raisons: [{ niveau: 'rouge', texte: 'Nuit tombée' }] },
  heures: [
    h(7, { hauteur_eau_m: 2, vent_kmh: 10, vent_direction_deg: 350, vagues_m: 1 }),
    h(8, { danger: 'vert', hauteur_eau_m: 4, vent_kmh: 20, vent_direction_deg: 10, vagues_m: 2 }),
    h(9, { danger: 'vert', hauteur_eau_m: 6 }),
    h(10, { hauteur_eau_m: 6.5 }),
    h(11, { danger: 'vert', hauteur_eau_m: 5 }),
  ],
  marees: [{ type: 'PM', instant: h(9).instant.replace(':00:00+', ':30:00+'), hauteur_m: 7 }],
  soleil: [{ lever: h(8).instant, coucher: h(17).instant }],
} as unknown as Conditions

describe('lire la mer à une heure donnée', () => {
  it('trace une marée qui passe par ses points sans jamais les dépasser', () => {
    const courbe = courbeDeMaree(CONDITIONS)

    expect(hauteurA(courbe, a(8))).toBeCloseTo(4)
    expect(hauteurA(courbe, a(9, 30))).toBeCloseTo(7)
    for (let t = a(6); t < a(12); t += 6e4) {
      expect(hauteurA(courbe, t)!).toBeLessThanOrEqual(7)
      expect(hauteurA(courbe, t)!).toBeGreaterThanOrEqual(2)
    }
    expect(hauteurA([], a(8))).toBeNull()
  })

  it('lit le relevé maintenant et la prévision plus tard, sans inventer ce qui manque', () => {
    const courbe = courbeDeMaree(CONDITIONS)

    expect(lireA(CONDITIONS, courbe, null)).toMatchObject({ maintenant: true, danger: 'rouge', vent: 12 })
    const entre = lireA(CONDITIONS, courbe, a(7, 30))
    expect(entre).toMatchObject({ danger: 'rouge', vent: 15, vagues: 1.5, nuit: true, periode: null })
    // De 350° à 10°, le vent passe par le nord.
    expect(entre.ventDe).toBeCloseTo(0)
    expect(lireA(CONDITIONS, courbe, a(9))).toMatchObject({
      danger: 'vert',
      vent: null,
      tendance: 'montante',
    })
  })

  it('dit jusqu’à quand la mer est verte, ou quand elle le redevient', () => {
    const { heures } = CONDITIONS
    const dire = (t: number, niveau: 'vert' | 'rouge') =>
      direFenetre(fenetreVerte(heures, t, niveau), niveau, t, a(7)).replace(/\s/g, ' ')

    expect(dire(a(7), 'rouge')).toBe('Vert de 8 h à 10 h, soit 2 h.')
    expect(dire(a(9, 20), 'vert')).toBe('Vert jusqu’à 10 h, encore 40 min.')
    expect(dire(a(10), 'rouge')).toBe('Vert à partir de 11 h.')
    expect(dire(a(11), 'vert')).toBe('Vert jusqu’à la fin de la prévision.')
    expect(fenetreVerte(heures.slice(0, 1), a(7), 'rouge')).toBeNull()
  })

  it('garde le danger en cours jusqu’à l’heure pile pour la bouée', () => {
    const { heures } = pourLeMonde(CONDITIONS)
    const proche = (t: number) =>
      heures.reduce((x, y) => (Math.abs(ms(y.instant) - t) < Math.abs(ms(x.instant) - t) ? y : x)).danger

    expect(proche(a(7, 45))).toBe('rouge')
    expect(proche(a(8))).toBe('vert')
    expect(proche(a(9, 50))).toBe('vert')
    expect(proche(a(10))).toBe('rouge')
    expect(heures.every((l, i) => i === 0 || ms(l.instant) > ms(heures[i - 1]!.instant))).toBe(true)
  })

  it('écrit les heures, les durées et les jours comme le reste du Large', () => {
    expect(espacer('Vas-y entre 10h30 et 11h.').replace(/\s/g, ' ')).toBe('Vas-y entre 10 h 30 et 11 h.')
    expect(ecrireDuree(80 * 6e4).replace(/\s/g, ' ')).toBe('1 h 20')
    expect(nomDuJour(a(30), a(7))).toBe('demain')
    expect(faitNuit(CONDITIONS, a(17))).toBe(true)
    expect(faitNuit(CONDITIONS, a(12))).toBe(false)
  })
})
