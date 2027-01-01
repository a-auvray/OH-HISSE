import { describe, expect, it } from 'vitest'

import { consignesEnMots, direRenfo, echauffementParExercice, enSeries, enTemps } from './execution'

describe('Dire une ligne du programme', () => {
  it('écrit les temps comme on les dit', () => {
    expect([5, 60, 90, 125, 240].map(enTemps)).toEqual(['5 s', '1 min', '1 min 30', '2 min 05', '4 min'])
  })

  it('compte un maintien en secondes, le reste en répétitions', () => {
    expect(enSeries({ series: 3, reps: 5 })).toBe('3 × 5')
    expect(enSeries({ series: 2, reps: 1, methode: 'maintien', duree_s: 17 }, '×')).toBe('2×17 s')
    expect(enSeries({ series: 2, reps: 1, methode: 'maintien' })).toBe('2 × maintien')
  })

  it('ne dit que ce que le programme demande', () => {
    expect(consignesEnMots({ prise: 'pronation', pause_s: 2, repos_s: 180 })).toEqual([
      'prise pronation',
      'pause 2 s',
      'repos 3 min',
    ])
    expect(consignesEnMots({ prise: null, pause_s: 0 })).toEqual([])
  })

  it('range l’échauffement par exercice, l’isolation sans charge', () => {
    const p = { charge_externe: false, series: 1, charge_kg: 0 }
    expect(
      echauffementParExercice([
        { ...p, exercice_id: 9, exercice: 'Scap pulls', series: 2, reps: 8, charge_kg: null, renfo: true },
        { ...p, exercice_id: 1, exercice: 'Traction', series: 2, reps: 3 },
        { ...p, exercice_id: 1, exercice: 'Traction', reps: 1, charge_kg: 20 },
        { ...p, exercice_id: 1, exercice: 'Traction', reps: 1, methode: 'maintien', duree_s: 8 },
      ]),
    ).toEqual([
      { id: 9, nom: 'Scap pulls', series: ['2 × 8'] },
      {
        id: 1,
        nom: 'Traction',
        series: ['2 × 3 au poids du corps', '1 rep à +20 kg', '8 s au poids du corps'],
      },
    ])
  })

  it('rappelle les répétitions de l’isolation si elles sont écrites', () => {
    expect(direRenfo({ exercice_id: 1, exercice: 'Curl', series: 1 })).toBe('Curl, 1 série')
    expect(direRenfo({ exercice_id: 1, exercice: 'Curl', series: 3, reps: 12, pause_s: 1 })).toBe(
      'Curl, 3 séries de 12 (pause 1 s)',
    )
  })
})
