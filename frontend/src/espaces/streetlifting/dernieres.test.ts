import { describe, expect, it } from 'vitest'

import type { SeanceLue } from '../../api/types'
import { dAvant, derniereFois, dernierRenfo } from './dernieres'
import { kilosHisses } from './kilos'

const seance = (id: number, date: string, series: object[], renfo: object[] = []) =>
  ({ id, date, nom: null, series, renfo, records: [], impact: [] }) as unknown as SeanceLue
const serie = (exercice_id: number, module: string, reps: number, lest_kg: number) => ({
  exercice_id,
  module,
  reps,
  lest_kg,
  type_serie: 'travail',
})
const SEANCES = [
  seance(1, '2026-12-01', [serie(1, 'force', 5, 10)], [{ exercice_id: 6, series: 3 }]),
  seance(2, '2026-12-08', [serie(1, 'volume', 8, 5), serie(2, 'force', 3, 20)]),
  seance(3, '2026-12-20', [serie(1, 'force', 3, 30)]),
]
const categorie = () => 'principal'

describe('La dernière fois', () => {
  it('ne regarde ni après la date, ni la séance qu’on modifie', () => {
    expect(dAvant(SEANCES, '2026-12-10').map((s) => s.id)).toEqual([2, 1])
    expect(dAvant(SEANCES, '2026-12-20', 3).map((s) => s.id)).toEqual([2, 1])
  })

  it('ne mélange pas une force et un volume du même exercice', () => {
    const avant = dAvant(SEANCES, '2026-12-10')
    expect(derniereFois(avant, 'force', categorie, 1)).toMatchObject({ date: '2026-12-01' })
    expect(derniereFois(avant, 'force', categorie)).toMatchObject({ date: '2026-12-08', exercice_id: 2 })
    expect(derniereFois(avant, 'test', categorie)).toBeNull()
    expect(dernierRenfo(avant, 6)).toEqual({ date: '2026-12-01', series: 3 })
    expect(dernierRenfo(avant, 7)).toBeNull()
  })
})

describe('Les kilos hissés', () => {
  it('suivent la règle du serveur : part du poids du corps, barre seule, inconnu', () => {
    expect(kilosHisses(8, 20, {}, 75)).toBe(760)
    expect(kilosHisses(10, 0, { part_poids_du_corps: 0.69 }, 100)).toBeCloseTo(690)
    expect(kilosHisses(5, 80, { charge_externe: true }, null)).toBe(400)
    expect(kilosHisses(5, 20, {}, null)).toBeNull()
    expect(kilosHisses(5, null, {}, 75)).toBeNull()
  })
})
