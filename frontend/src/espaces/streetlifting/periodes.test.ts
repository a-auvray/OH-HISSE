import { describe, expect, it } from 'vitest'

import type { PeriodeColoree } from '../../api/types'
import { bandesDuGraphique, datesDe, periodesDuJour, periodesEntre } from './periodes'

const POLOGNE: PeriodeColoree = {
  id: 1,
  debut: '2026-12-12',
  fin: '2026-12-20',
  libelle: 'Pologne : pas de salle',
  couleur: 'turquoise',
}
const MALADE: PeriodeColoree = {
  ...POLOGNE,
  id: 2,
  debut: '2026-12-15',
  fin: '2026-12-15',
  libelle: 'Malade',
}
const point = (date: string, extra = {}) => ({ date, valeur: 40, seances: 1, ...extra })

describe('les périodes coloriées', () => {
  it('disent leurs dates et leur durée', () => {
    expect(datesDe(POLOGNE)).toBe('12 déc. au 20 déc. · 9 jours')
    expect(datesDe(MALADE)).toBe('15 déc.')
  })

  it('comptent les jours juste au changement d’heure', () => {
    expect(datesDe({ debut: '2026-10-24', fin: '2026-10-26' })).toContain('3 jours')
  })

  it('un jour prend la couleur de la plus courte, bornes comprises', () => {
    expect(periodesDuJour([POLOGNE, MALADE], '2026-12-15').map((p) => p.id)).toEqual([2, 1])
    expect(periodesDuJour([POLOGNE], '2026-12-12')).toHaveLength(1)
    expect(periodesDuJour([POLOGNE], '2026-12-20')).toHaveLength(1)
    expect(periodesDuJour([POLOGNE], '2026-12-21')).toHaveLength(0)
  })

  it('se retrouvent si elles débordent de la fenêtre', () => {
    expect(periodesEntre([POLOGNE], '2026-12-18', '2027-01-31')).toHaveLength(1)
    expect(periodesEntre([POLOGNE], '2026-12-21', '2027-01-31')).toHaveLength(0)
  })
})

describe('leur place derrière un graphique', () => {
  it('suit le temps sur une courbe', () => {
    const [bande] = bandesDuGraphique([POLOGNE], [point('2026-12-01'), point('2026-12-31')], false)
    expect(bande?.de).toBeCloseTo(10.5 / 30)
    expect(bande?.a).toBeCloseTo(19.5 / 30)
  })

  it('s’arrête aux bords de la courbe', () => {
    const points = [point('2026-12-14'), point('2026-12-18')]
    expect(bandesDuGraphique([POLOGNE], points, false)[0]).toMatchObject({ de: 0, a: 1 })
  })

  it('disparaît hors de la courbe, sans point, ou avec un seul', () => {
    expect(bandesDuGraphique([POLOGNE], [point('2026-11-01'), point('2026-12-01')], false)).toEqual([])
    expect(bandesDuGraphique([POLOGNE], [], false)).toEqual([])
    expect(bandesDuGraphique([POLOGNE], [point('2026-12-15')], false)).toEqual([])
  })

  it('couvre les semaines ou les mois touchés sur des barres', () => {
    const semaines = ['2026-11-30', '2026-12-07', '2026-12-14', '2026-12-21'].map((d) =>
      point(d, { periode: 'semaine' }),
    )
    expect(bandesDuGraphique([POLOGNE], semaines, true)[0]).toMatchObject({ de: 0.25, a: 0.75 })
    const mois = ['2026-11-01', '2026-12-01'].map((d) => point(d, { periode: 'mois' }))
    expect(bandesDuGraphique([POLOGNE], mois, true)[0]).toMatchObject({ de: 0.5, a: 1 })
  })
})
