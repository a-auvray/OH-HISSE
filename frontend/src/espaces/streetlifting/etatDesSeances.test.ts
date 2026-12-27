import { describe, expect, it } from 'vitest'

import type { BlocLu } from '../../api/types'
import { placeDuJour, seancesDuModele, toutesLesSeances } from './etatDesSeances'

const bloc = (extra: object): BlocLu =>
  ({
    id: 1,
    nom: 'Force',
    type: 'force',
    cycles: 1,
    debut: '2026-12-07',
    fin: null,
    objectifs_ids: [],
    seances_realisees: 0,
    seances_total: 0,
    actif: true,
    seances: [],
    ...extra,
  }) as BlocLu

const JOUR = '2026-12-24'

describe('état des séances d’un programme', () => {
  it('distingue faite, à rattraper, prévue et abandonnée', () => {
    const b = bloc({
      seances: [
        { nom: 'A', date: '2026-12-08' },
        { nom: 'B', date: '2026-12-14', date_fin: '2026-12-20' },
        { nom: 'C', date: '2026-12-26', titre: 'Traction 3×5' },
        { nom: 'D', date: '2026-12-10' },
      ],
      faites: [{ rang_modele: 0, seance_id: 3, date: '2026-12-09' }],
      changements: [{ rang_modele: 3, abandonnee: true, prevue_le: null, journal: [] }],
    })
    const s = seancesDuModele(b, JOUR)
    expect(s.map((x) => x.etat)).toEqual(['faite', 'retard', 'prevue', 'abandonnee'])
    // Faite : son vrai jour. À rattraper : le dernier jour possible.
    expect(s.map((x) => x.date)).toEqual(['2026-12-09', '2026-12-20', '2026-12-26', '2026-12-10'])
    expect(s[2]!.titre).toBe('Traction 3×5')
    expect(s[0]!.x).toBe(0)
    expect(s[2]!.x).toBe(1)
  })

  it('n’est pas en retard un jour encore possible, ni dans un programme clos', () => {
    const seances = [{ nom: 'A', date: '2026-12-20', date_fin: '2026-12-24' }]
    expect(seancesDuModele(bloc({ seances }), JOUR)[0]!.etat).toBe('prevue')
    const clos = bloc({ seances: [{ nom: 'A', date: '2026-12-01' }], fin: '2026-12-10' })
    expect(seancesDuModele(clos, JOUR)[0]!.etat).toBe('prevue')
  })

  it('déroule les cycles dans l’ordre', () => {
    const b = bloc({
      cycles: 2,
      seances: [{ nom: 'A' }, { nom: 'B' }],
      faites: [
        { rang_modele: 0, seance_id: 1, date: '2026-12-01' },
        { rang_modele: 1, seance_id: 2, date: '2026-12-03' },
        { rang_modele: 0, seance_id: 3, date: '2026-12-08' },
      ],
    })
    expect(toutesLesSeances(b, JOUR).map((s) => [s.titre, s.etat])).toEqual([
      ['A', 'faite'],
      ['B', 'faite'],
      ['A', 'faite'],
      ['B', 'prevue'],
    ])
    expect(seancesDuModele(b, JOUR).map((s) => s.etat)).toEqual(['faite', 'prevue'])
  })

  it('place aujourd’hui entre la première et la dernière séance, ou nulle part', () => {
    const entre = (debut: string, fin: string) =>
      placeDuJour(
        seancesDuModele(
          bloc({
            seances: [
              { nom: 'A', date: debut },
              { nom: 'B', date: fin },
            ],
          }),
          JOUR,
        ),
        JOUR,
      )
    expect(entre('2026-12-14', '2027-01-03')).toBeCloseTo(0.5)
    expect(entre('2026-12-26', '2027-01-03')).toBeNull()
    expect(placeDuJour(seancesDuModele(bloc({ seances: [{ nom: 'A' }] }), JOUR), JOUR)).toBeNull()
  })

  it('supporte un programme vide ou d’une seule séance', () => {
    expect(seancesDuModele(bloc({}), JOUR)).toEqual([])
    expect(seancesDuModele(bloc({ seances: [{ nom: 'A' }] }), JOUR)[0]).toMatchObject({ x: 0, pile: 0 })
  })
})
