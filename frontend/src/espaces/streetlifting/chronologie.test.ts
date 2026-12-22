import { describe, expect, it } from 'vitest'

import type { BlocLu, PointEvolution } from '../../api/types'
import {
  agreger,
  agregerNature,
  blocDuJour,
  cransDuBloc,
  cumuler,
  grilleDuMois,
  legendePoint,
  naturesFaites,
} from './chronologie'

describe('grilleDuMois', () => {
  it('novembre 2026 commence un dimanche : la grille part du lundi 26 octobre', () => {
    const grille = grilleDuMois(2026, 10)

    expect(grille[0]?.[0]).toBe('2026-10-26')
    expect(grille[0]?.[6]).toBe('2026-11-01')
    expect(grille.at(-1)?.at(-1)).toBe('2026-12-06')
    expect(grille.every((s) => s.length === 7)).toBe(true)
  })

  it('un mois qui commence un lundi ne déborde pas avant', () => {
    expect(grilleDuMois(2026, 5)[0]?.[0]).toBe('2026-06-01')
  })
})

const bloc = (id: number, debut: string, fin: string | null, actif: boolean) =>
  ({ id, debut, fin, actif, nom: `B${id}` }) as BlocLu

describe('blocDuJour', () => {
  const blocs = [bloc(1, '2026-10-01', '2026-10-31', false), bloc(2, '2026-11-02', null, true)]

  it('trouve le bloc qui couvre le jour', () => {
    expect(blocDuJour(blocs, '2026-10-15', '2026-11-18')?.id).toBe(1)
    expect(blocDuJour(blocs, '2026-11-10', '2026-11-18')?.id).toBe(2)
  })

  it('un bloc actif sans fin s’arrête à aujourd’hui', () => {
    expect(blocDuJour(blocs, '2026-11-25', '2026-11-18')).toBeUndefined()
    expect(blocDuJour(blocs, '2026-11-01', '2026-11-18')).toBeUndefined()
  })
})

describe('agreger', () => {
  const point = (date: string, e1rm: number | null, tonnage: number, rpe: number | null) =>
    ({
      date,
      e1rm_lest_kg: e1rm,
      tonnage_kg: tonnage,
      rpe_moyen: rpe,
      series: 4,
      reps: 20,
    }) as PointEvolution

  const points = [
    point('2026-11-02', 40, 1000, 8), // lundi
    point('2026-11-05', 42.5, 1200, 7), // même semaine
    point('2026-11-12', null, 800, null),
  ]

  it('par séance : un point par séance qui a une valeur', () => {
    expect(agreger(points, 'e1rm_lest_kg', 'seance').map((p) => p.valeur)).toEqual([40, 42.5])
  })

  it('par semaine : meilleur 1RM, somme du tonnage, moyenne du RPE', () => {
    expect(agreger(points, 'e1rm_lest_kg', 'semaine')).toEqual([
      { date: '2026-11-02', valeur: 42.5, seances: 2, periode: 'semaine' },
    ])
    expect(agreger(points, 'tonnage_kg', 'semaine').map((p) => p.valeur)).toEqual([2200, 800])
    expect(agreger(points, 'rpe_moyen', 'semaine')[0]?.valeur).toBe(7.5)
  })

  it('par mois', () => {
    expect(agreger(points, 'series', 'mois')).toEqual([
      { date: '2026-11-01', valeur: 12, seances: 3, periode: 'mois' },
    ])
  })
})

/** L'historique réel des tractions, du 1er au 21 décembre 2026. */
const TRACTIONS = (
  [
    ['2026-12-01', 'force', '3×5', 22, 8.3, 1485],
    ['2026-12-07', 'poids_de_corps', '5×5', 0, 6, 1925],
    ['2026-12-08', 'cluster', '3×3 cluster', 30, 9, 963],
    ['2026-12-12', 'volume', '4×6', 12.5, 7.9, 2148],
    ['2026-12-21', 'cluster', '3×3 cluster', 30, 10, 961.6],
  ] as const
).map(([date, nature, format, charge_max_kg, rpe_moyen, tonnage_kg]) => ({
  date,
  tonnage_kg,
  charge_max_kg,
  rpe_moyen,
  natures: [{ nature, format, charge_max_kg, rpe_moyen }],
})) as unknown as PointEvolution[]

describe('agregerNature', () => {
  it('ne relie que des séances de même nature : plus de dents de scie', () => {
    const clusters = agregerNature(TRACTIONS, 'charge_max_kg', 'seance', 'cluster')

    expect(clusters.map((p) => [p.date, p.valeur, p.detail])).toEqual([
      ['2026-12-08', 30, '3×3 cluster · RPE 9'],
      ['2026-12-21', 30, '3×3 cluster · RPE 10'],
    ])
    expect(agregerNature(TRACTIONS, 'charge_max_kg', 'seance', 'volume')).toHaveLength(1)
    expect(agregerNature(TRACTIONS, 'charge_max_kg', 'seance', null)).toEqual([])
  })

  it('le RPE se lit avec la charge qui va avec', () => {
    expect(agregerNature(TRACTIONS, 'rpe_moyen', 'seance', 'cluster')[1]?.detail).toBe(
      '3×3 cluster · à 30 kg de lest',
    )
    expect(agregerNature(TRACTIONS, 'rpe_moyen', 'seance', 'poids_de_corps')[0]?.detail).toBe(
      '5×5 · sans lest',
    )
  })

  it('une séance qui mêle deux natures compte dans chacune', () => {
    const mixte = {
      date: '2026-12-23',
      natures: [
        { nature: 'cluster', format: '3×3 cluster', charge_max_kg: 32.5, rpe_moyen: 8 },
        { nature: 'volume', format: '3×8', charge_max_kg: 10, rpe_moyen: null },
      ],
    } as unknown as PointEvolution

    expect(agregerNature([mixte], 'charge_max_kg', 'seance', 'cluster')[0]?.valeur).toBe(32.5)
    expect(agregerNature([mixte], 'charge_max_kg', 'seance', 'volume')[0]?.detail).toBe('3×8 · sans RPE')
    expect(agregerNature([mixte], 'rpe_moyen', 'seance', 'volume')).toEqual([])
  })
})

describe('naturesFaites', () => {
  it('la plus fréquente d’abord, et pas de charge à suivre au poids du corps', () => {
    expect(naturesFaites(TRACTIONS, 'charge_max_kg')).toEqual([
      { id: 'cluster', seances: 2 },
      { id: 'force', seances: 1 },
      { id: 'volume', seances: 1 },
    ])
    expect(naturesFaites(TRACTIONS, 'rpe_moyen').map((n) => n.id)).toContain('poids_de_corps')
  })

  it('un serveur pas encore à jour n’envoie pas les natures', () => {
    expect(naturesFaites([{ date: '2026-12-01' } as PointEvolution], 'rpe_moyen')).toEqual([])
  })
})

describe('cumuler', () => {
  it('une barre par semaine jusqu’à aujourd’hui, à zéro quand rien n’a été fait', () => {
    const semaines = cumuler(TRACTIONS, 'tonnage_kg', 'semaine', '2026-12-22')

    expect(semaines.map((p) => [p.date, p.valeur, p.seances])).toEqual([
      ['2026-11-30', 1485, 1],
      ['2026-12-07', 5036, 3],
      ['2026-12-14', 0, 0],
      ['2026-12-21', 961.6, 1],
    ])
    expect(semaines.map((p) => p.enCours ?? false)).toEqual([false, false, false, true])
  })

  it('par mois, en passant l’année', () => {
    expect(cumuler(TRACTIONS, 'tonnage_kg', 'mois', '2027-01-03').map((p) => p.date)).toEqual([
      '2026-12-01',
      '2027-01-01',
    ])
  })

  it('sans séance, aucune barre', () => {
    expect(cumuler([], 'series', 'semaine', '2026-12-22')).toEqual([])
  })
})

describe('legendePoint', () => {
  it.each([
    [{ date: '2026-12-12', valeur: 1, seances: 1, detail: '4×6 · RPE 7,9' }, '12 déc. · 4×6 · RPE 7,9'],
    [
      { date: '2026-12-07', valeur: 1, seances: 3, periode: 'semaine' as const },
      'semaine du 7 déc. · 3 séances',
    ],
    [
      { date: '2026-12-21', valeur: 0, seances: 0, periode: 'semaine' as const, enCours: true },
      'semaine du 21 déc. · aucune séance · en cours',
    ],
    [{ date: '2026-12-01', valeur: 1, seances: 1, periode: 'mois' as const }, 'décembre 2026'],
  ])('%o', (point, attendu) => {
    expect(legendePoint(point)).toBe(attendu)
  })
})

describe('cransDuBloc', () => {
  it('un cran par séance quand le bloc est court', () => {
    expect(cransDuBloc(2, 3)).toEqual(['fait', 'courant', 'a-venir'])
  })

  it.each([
    [1, 0],
    [76, 12],
    [150, 23],
  ])('sur 150 séances, la n° %i est au cran %i', (numero, rang) => {
    const crans = cransDuBloc(numero, 150)

    expect(crans).toHaveLength(24)
    expect(crans.indexOf('courant')).toBe(rang)
  })
})
