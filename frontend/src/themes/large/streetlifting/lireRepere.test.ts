import { describe, expect, it } from 'vitest'

import type { PointEvolution } from '../../../api/types'
import { METRIQUES } from '../../../espaces/streetlifting/metriques'
import { type Contexte, lireRepere } from './lireRepere'
import type { Repere } from './reperes'

const seance = (date: string, poids_du_corps_kg: number | null, charge_externe = false) =>
  ({
    seance_id: 1,
    date,
    series: 3,
    reps: 9,
    tonnage_kg: 270,
    poids_du_corps_kg,
    charge_externe,
    charge_max_kg: 30,
    e1rm_total_kg: null,
    natures: [],
  }) as unknown as PointEvolution

const contexte = (id: string, seances: PointEvolution[], externe = false): Contexte => ({
  definition: METRIQUES.find((m) => m.id === id)!,
  externe,
  objectif: null,
  seances,
})
const lue = (s: PointEvolution) => {
  const r: Repere = { cle: s.date, date: s.date, genre: 'point', valeur: 30, seances: [s] }
  return lireRepere(r, contexte('charge_max_kg', [s], s.charge_externe)).details.join(' ; ')
}
/** La semaine du lundi 2 novembre 2026. */
const semaine = (seances: PointEvolution[], externe = false) => {
  const point = { date: '2026-11-02', valeur: 540, seances: 2, periode: 'semaine' as const }
  const r: Repere = { cle: point.date, date: point.date, genre: 'point', valeur: 540, point, seances: [] }
  return lireRepere(r, contexte('tonnage_kg', seances, externe)).quoi
}

describe('Les kilos hissés disent ce qu’ils comptent', () => {
  it('pour une séance', () => {
    expect(lue(seance('2026-11-04', 77))).toContain('270 kg hissés, poids du corps compris')
    expect(lue(seance('2026-11-04', null))).toContain('270 kg hissés, lest seul, poids du corps inconnu')
    expect(lue(seance('2026-11-04', null, true))).not.toMatch(/lest|poids du corps/)
  })

  it('pour une semaine, sans regarder les autres', () => {
    const [avec, sans, apres] = [
      seance('2026-11-02', 77),
      seance('2026-11-08', null),
      seance('2026-11-09', null),
    ]
    expect(semaine([avec, apres])).toBe('Hissés en tout, poids du corps compris')
    expect(semaine([sans, apres])).toBe('Hissés en tout, lest seul, poids du corps inconnu')
    expect(semaine([avec, sans, apres])).toBe(
      'Hissés en tout, poids du corps compris, sauf 1 séance sans pesée',
    )
    expect(semaine([seance('2026-11-04', null, true)], true)).toBe('Hissés en tout')
  })
})
