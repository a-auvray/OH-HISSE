import { describe, expect, it } from 'vitest'

import type { PeriodeColoree } from '../../api/types'
import { pistesDuJour, rubansDeLaSemaine } from './rubans'

const periode = (id: number, debut: string, fin: string): PeriodeColoree => ({
  id,
  debut,
  fin,
  libelle: `P${id}`,
  couleur: 'rose',
})
const SEMAINE = Array.from({ length: 7 }, (_, i) => `2026-12-${14 + i}`)

describe('rubansDeLaSemaine', () => {
  it('coupe une période à la semaine et dit si elle vient d’avant ou continue', () => {
    const [ruban] = rubansDeLaSemaine([periode(1, '2026-12-12', '2027-01-03')], SEMAINE)
    expect(ruban).toMatchObject({ de: '2026-12-14', jours: 7, piste: 0, commence: false, finit: false })
  })

  it('garde ses bords quand elle tient dans la semaine, même un seul jour', () => {
    const [ruban] = rubansDeLaSemaine([periode(1, '2026-12-16', '2026-12-16')], SEMAINE)
    expect(ruban).toMatchObject({ de: '2026-12-16', jours: 1, commence: true, finit: true })
  })

  it('met deux périodes qui se croisent sur deux pistes, et réutilise la place libre', () => {
    const rubans = rubansDeLaSemaine(
      [
        periode(3, '2026-12-18', '2026-12-20'),
        periode(1, '2026-12-10', '2026-12-17'),
        periode(2, '2026-12-16', '2026-12-16'),
      ],
      SEMAINE,
    )
    expect(rubans.map((r) => [r.periode.id, r.piste])).toEqual([
      [1, 0],
      [2, 1],
      [3, 0],
    ])
    expect(pistesDuJour(rubans, SEMAINE, '2026-12-15')).toBe(1)
    expect(pistesDuJour(rubans, SEMAINE, '2026-12-16')).toBe(2)
  })

  it('ignore les périodes d’une autre semaine', () => {
    const rubans = rubansDeLaSemaine([periode(1, '2026-12-01', '2026-12-13')], SEMAINE)
    expect(rubans).toEqual([])
    expect(pistesDuJour(rubans, SEMAINE, '2026-12-14')).toBe(0)
  })
})
