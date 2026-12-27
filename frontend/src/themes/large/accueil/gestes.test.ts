import { beforeEach, describe, expect, it } from 'vitest'

import { gestesASouffler, noterGeste, noterVisite } from './indices'
import { auQuart } from './useJournee'
import { capDuGeste, resister } from './useTirage'

describe('tirer le paysage', () => {
  it('va à l’opposé de la main', () => {
    expect(capDuGeste('x', 1)).toBe('streetlifting')
    expect(capDuGeste('x', -1)).toBe('marine')
    expect(capDuGeste('y', 1)).toBe('vie-courante')
    expect(capDuGeste('y', -1)).toBe('objectifs')
  })

  it('résiste de plus en plus, sans jamais emmener jusqu’au bout', () => {
    expect(resister(0)).toBeCloseTo(0)
    expect(resister(0.1)).toBeGreaterThan(0.1)
    expect(resister(0.2) - resister(0.1)).toBeLessThan(resister(0.1))
    expect(resister(5)).toBeLessThanOrEqual(0.34)
    expect(resister(-0.1)).toBeCloseTo(-resister(0.1))
  })
})

describe('faire défiler la journée', () => {
  const t = new Date(2026, 11, 24, 7, 36).getTime()
  it('s’arrête aux quarts d’heure, et retombe sur maintenant', () => {
    expect(auQuart(0.05, t)).toBe(0)
    const h = auQuart(2, t)
    expect(new Date(t + h * 36e5).getMinutes()).toBe(30)
    expect(auQuart(0.13, t)).toBeGreaterThanOrEqual(0)
  })
})

describe('les gestes soufflés', () => {
  beforeEach(() => localStorage.clear())
  it('s’effacent une fois faits, ou après quelques visites', () => {
    expect(gestesASouffler()).toEqual(['molette', 'tirer'])
    noterGeste('molette')
    expect(gestesASouffler()).toEqual(['tirer'])
    for (let i = 0; i < 4; i++) noterVisite()
    expect(gestesASouffler()).toEqual([])
  })
  it('survivent à un stockage abîmé', () => {
    localStorage.setItem('oh-hisse.large.indices', 'pas du JSON')
    expect(gestesASouffler()).toHaveLength(2)
  })
})
