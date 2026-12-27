import { expect, it } from 'vitest'

import type { ReglagesRappels } from '../../../api/types'
import { mats, place, plages } from './bande'

const R = {
  debut: '08:00',
  fin: '21:00',
  saisie: true,
  saisie_heure: '08:00',
  seance: true,
  seance_heure: '08:00',
  bilan: true,
  bilan_jour: 6,
  bilan_heure: '19:00',
  fenetre: false,
} as ReglagesRappels

it('place une heure dans la journée, même pendant qu’on l’écrit', () => {
  expect(place('06:00')).toBe(0.25)
  expect(place('18:30')).toBeCloseTo(0.7708, 3)
  expect(place('')).toBe(0)
})

it('hisse l’un au-dessus de l’autre deux rappels à la même heure, et retourne celui du soir', () => {
  expect(mats(R).map((m) => [m.cle, m.etage, m.gauche])).toEqual([
    ['saisie', 0, false],
    ['seance', 1, false],
    ['bilan', 2, true],
  ])
  expect(mats(R)[2]?.nom).toBe('Bilan, dimanche')
})

it('ne montre pas un rappel éteint', () => {
  expect(mats({ ...R, saisie: false, bilan: false }).map((m) => [m.cle, m.etage])).toEqual([['seance', 0]])
})

it('coupe en deux une plage qui passe minuit', () => {
  expect(plages('08:00', '20:00')).toEqual([[8 / 24, 20 / 24]])
  expect(plages('18:00', '06:00')).toEqual([
    [0, 0.25],
    [0.75, 1],
  ])
})
