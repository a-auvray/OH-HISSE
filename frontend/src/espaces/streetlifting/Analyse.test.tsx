import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { rendre } from '../../test/rendu'
import { Analyse } from './Analyse'

const point = (date: string, e1rm: number) => ({
  date,
  e1rm_lest_kg: e1rm,
  tonnage_kg: 2000,
  series: 4,
  reps: 12,
  rpe_moyen: 8,
})

function simuler(exercice: string, charge_externe: boolean, avant: number, apres: number) {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (requete) => {
    const url = requete instanceof Request ? requete.url : String(requete)
    if (url.includes('/evolution/')) {
      return Response.json([point('2026-11-04', avant), point('2026-11-21', apres)])
    }
    return Response.json([{ id: 4, nom: exercice, categorie: 'principal', charge_externe }])
  })
}

const tuile = (titre: string) => screen.getByText(titre).parentElement!

describe('Analyse, vue classique', () => {
  it('écrit le 1RM d’un exercice au lest avec son « + »', async () => {
    simuler('Traction', false, 35.5, 41.5)
    rendre(<Analyse />)

    // Le dernier 1RM est aussi le meilleur : le chiffre apparaît deux fois.
    expect(await screen.findAllByText('+41,5')).toHaveLength(2)
    expect(tuile('Progression')).toHaveTextContent('+6 kg')
    expect(screen.getByText(/1RM estimé · kg de lest/)).toBeInTheDocument()
  })

  it('écrit le 1RM d’un exercice à charge externe sans « + » ni lest, la progression gardant son signe', async () => {
    simuler('Développé couché', true, 120, 126.5)
    rendre(<Analyse />)

    expect(await screen.findAllByText('126,5')).toHaveLength(2)
    expect(tuile('1RM actuel')).toHaveTextContent('126,5 kg')
    expect(tuile('Meilleur')).toHaveTextContent('126,5 kg')
    expect(tuile('Progression')).toHaveTextContent('+6,5 kg')
    expect(screen.getByText(/1RM estimé · kg à la barre/)).toBeInTheDocument()
    expect(screen.queryByText(/lest/)).not.toBeInTheDocument()
  })
})
