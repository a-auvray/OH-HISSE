import { describe, expect, it } from 'vitest'

import {
  comparerLesPrises,
  direMaintien,
  direMenton,
  lireLeMenton,
  type Maintien,
  parPrise,
  titreTechnique,
} from './technique'

const tenu = (prise: Maintien['prise'], duree_s: number, lest_kg = 15, date = '2027-01-01'): Maintien => ({
  seance_id: 1,
  date,
  duree_s,
  lest_kg,
  prise,
  rpe: null,
})
const menton = (oui: number, limite: number, non: number, charge_passee_kg: number | null = null) => ({
  seance_id: oui,
  date: '2027-01-02',
  oui,
  limite,
  non,
  charge_passee_kg,
})

describe('Comparer les prises', () => {
  it('ne compare qu’à charge égale', () => {
    expect(comparerLesPrises([tenu('pronation', 20, 10), tenu('supination', 12, 15)])).toMatch(
      /^Pas encore deux prises/,
    )
    expect(comparerLesPrises([tenu('pronation', 30, 0), tenu('pronation', 17), tenu('supination', 20)])).toBe(
      'Tu tiens plus longtemps en supination : 20 s contre 17 s en pronation, à +15 kg.',
    )
  })

  it('dit l’égalité, la prise seule, et l’absence de prise', () => {
    expect(comparerLesPrises([tenu('pronation', 20, 0), tenu('supination', 20, 0)])).toBe(
      'Aussi longtemps en pronation qu’en supination : 20 s au poids du corps.',
    )
    expect(comparerLesPrises([tenu('neutre', 20)])).toMatch(/^Seulement en neutre/)
    expect(comparerLesPrises([tenu(null, 20)])).toBeNull()
  })

  it('range du plus récent au plus ancien, la prise la plus travaillée d’abord', () => {
    const prises = parPrise([tenu('supination', 5), tenu('pronation', 10), tenu('pronation', 12)])
    expect(prises.map((p) => [p.nom, p.maintiens.map((m) => m.duree_s)])).toEqual([
      ['pronation', [12, 10]],
      ['supination', [5]],
    ])
  })

  it('rappelle ce qui était prévu seulement si c’est différent', () => {
    expect(direMaintien({ ...tenu('pronation', 17), duree_prevue_s: 20 })).toBe('17 s à +15 kg (prévu 20 s)')
    expect(direMaintien({ ...tenu('pronation', 20), duree_prevue_s: 20 })).toBe('20 s à +15 kg')
  })
})

describe('Suivre le menton', () => {
  it('compare la dernière séance à celle d’avant', () => {
    expect(lireLeMenton([])).toBeNull()
    expect(lireLeMenton([menton(1, 0, 1)])).toMatch(/^Il passe franchement sur 1 série sur 2 le 2 janv\.$/)
    expect(lireLeMenton([menton(1, 0, 1), menton(4, 1, 0)])).toMatch(
      /4 séries sur 5 le 2 janv\., contre 1 série sur 2 la fois d’avant\.$/,
    )
  })

  it('ne dit que les réponses données, et jusqu’où il passe', () => {
    expect(direMenton(menton(4, 1, 0, 20))).toBe('4 oui, 1 limite · passé jusqu’à +20 kg')
    expect(direMenton(menton(0, 0, 2))).toBe('2 non')
  })

  it('titre ce qui a été noté', () => {
    expect(titreTechnique({ maintiens: [], mentons: [menton(1, 0, 0)] })).toBe('Passage du menton')
    expect(titreTechnique({ maintiens: [tenu(null, 3)], mentons: [] })).toBe('Maintiens')
  })
})
