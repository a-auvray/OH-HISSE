import { describe, expect, it } from 'vitest'

import { musclesEnCours } from './muscles'

const muscle = (code: string, restant_h: number) => ({ code, nom: code, gros: true, restant_h })

describe('muscles pas encore récupérés', () => {
  it('ne garde que ceux qui ont encore besoin de temps, du plus long au plus court', () => {
    const liste = musclesEnCours([muscle('triceps', 12), muscle('quadriceps', 0), muscle('dorsaux', 51.6)])

    expect(liste.map((m) => [m.code, m.heures])).toEqual([
      ['dorsaux', 52],
      ['triceps', 12],
    ])
  })

  it('reprend les seuils de la séance du jour', () => {
    const niveaux = musclesEnCours([muscle('a', 60), muscle('b', 30), muscle('c', 24)]).map((m) => m.niveau)

    expect(niveaux).toEqual(['repos', 'alleger', 'bientot'])
  })

  it('borne la barre et n’affiche jamais « 0 h » pour un muscle encore fatigué', () => {
    const [long, court] = musclesEnCours([muscle('a', 100), muscle('b', 0.2)])

    expect(long?.part).toBe(1)
    expect(court?.heures).toBe(1)
  })

  it('accepte un état sans détail', () => {
    expect(musclesEnCours(undefined)).toEqual([])
  })
})
