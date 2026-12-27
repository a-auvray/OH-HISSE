import { beforeEach, describe, expect, it } from 'vitest'

import { jamaisVu, maxBattu, retenir } from './maxBattu'

const levee = (charge_kg: number, date: string, seance_id = 1) => ({ charge_kg, date, seance_id })
const max = (actuel: ReturnType<typeof levee> | null, precedents: ReturnType<typeof levee>[] = []) => ({
  exercice_id: 3,
  actuel,
  precedents,
})

describe('Un max battu', () => {
  beforeEach(() => localStorage.clear())

  it('dit de combien, face au meilleur des précédents', () => {
    const avant = [levee(40, '2026-10-01'), levee(42.5, '2026-11-01')]
    expect(maxBattu(max(levee(47.5, '2026-12-20'), avant), '2026-12-27')).toBe(5)
  })

  it('distingue le premier max, un max ancien, à venir ou absent', () => {
    expect(maxBattu(max(levee(47.5, '2026-12-27')), '2026-12-27')).toBeNull()
    expect(maxBattu(max(levee(47.5, '2026-12-12')), '2026-12-27')).toBeUndefined()
    expect(maxBattu(max(levee(47.5, '2026-12-28')), '2026-12-27')).toBeUndefined()
    expect(maxBattu(max(null), '2026-12-27')).toBeUndefined()
  })

  it('n’est neuf qu’une fois, jusqu’au suivant', () => {
    const m = max(levee(47.5, '2026-12-27', 8))
    expect(jamaisVu(m)).toBe(true)
    retenir(m)
    expect(jamaisVu(m)).toBe(false)
    expect(jamaisVu(max(levee(50, '2027-01-02', 9)))).toBe(true)
    localStorage.setItem('oh-hisse.max-vus.v1', 'cassé')
    expect(jamaisVu(m)).toBe(true)
  })
})
