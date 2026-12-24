import { describe, expect, it } from 'vitest'

import {
  charge,
  chargeSansUnite,
  couleurRessenti,
  isoLocal,
  kg,
  lest,
  nombre,
  duree,
  heuresRestantes,
} from './format'

describe('format', () => {
  it('écrit une durée en heures et minutes', () => {
    expect([7.5, 8, 7.2, 0.5, 0, 7.999, -1].map(duree)).toEqual([
      '7 h 30',
      '8 h',
      '7 h 12',
      '0 h 30',
      '0 h',
      '8 h',
      '0 h',
    ])
  })

  it('n’annonce jamais « 0 h » tant que la récupération n’est pas finie', () => {
    expect([0.4, 1.4, 51.6, 0].map(heuresRestantes)).toEqual([1, 1, 52, 0])
  })

  it('écrit les charges à la française', () => {
    expect(kg(22.5)).toBe('22,5 kg')
    expect(kg(20)).toBe('20 kg')
    expect(kg(42.14, 1)).toBe('42,1 kg')
    expect(lest(22.5)).toBe('+22,5 kg')
    expect(lest(0)).toBe('PDC')
    expect(nombre(8.5)).toBe('8,5')
  })

  it('donne la date locale au format ISO', () => {
    expect(isoLocal(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05')
  })

  it.each([
    [1, 'rouge'],
    [4, 'rouge'],
    [5, 'orange'],
    [6, 'orange'],
    [7, 'vert'],
    [10, 'vert'],
  ] as const)('ressenti %i → %s', (ressenti, couleur) => {
    expect(couleurRessenti(ressenti)).toBe(couleur)
  })

  it('distingue le lest de la charge à la barre', () => {
    expect(charge(22.5)).toBe('+22,5 kg')
    expect(charge(0)).toBe('PDC')
    expect(charge(100, true)).toBe('100 kg')
    expect(charge(0, true)).toBe('0 kg') // à la barre, 0 n'est pas « poids du corps »
    expect(chargeSansUnite(42)).toBe('+42')
    expect(chargeSansUnite(123.3, true)).toBe('123,3')
  })
})
