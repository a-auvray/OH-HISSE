import { fireEvent, screen } from '@testing-library/react'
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
    expect(tuile('Max estimé')).toHaveTextContent('126,5 kg')
    expect(tuile('Record')).toHaveTextContent('126,5 kg')
    expect(tuile('Progression')).toHaveTextContent('+6,5 kg')
    expect(screen.getByText(/1RM estimé · kg à la barre/)).toBeInTheDocument()
    expect(screen.queryByText(/lest/)).not.toBeInTheDocument()
  })

  it('ne relie que des séances du même type, au choix', async () => {
    const seance = (date: string, nature: string, format: string, charge_max_kg: number) => ({
      ...point(date, 40),
      charge_max_kg,
      natures: [{ nature, format, charge_max_kg, rpe_moyen: 8 }],
    })
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (requete) => {
      const url = requete instanceof Request ? requete.url : String(requete)
      if (url.includes('/evolution/')) {
        return Response.json([
          seance('2026-12-08', 'cluster', '3×3 cluster', 30),
          seance('2026-12-12', 'volume', '4×6', 12.5),
          seance('2026-12-21', 'cluster', '3×3 cluster', 32.5),
        ])
      }
      return Response.json([{ id: 1, nom: 'Traction' }])
    })
    rendre(<Analyse />)
    fireEvent.click(await screen.findByRole('radio', { name: /Charge réelle/ }))

    const types = await screen.findByRole('radiogroup', { name: 'Type de séance' })
    expect(types).toHaveTextContent('Cluster 2Volume 1')
    expect(screen.getByRole('radio', { name: 'Cluster 2' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByText(/est-ce que je mets plus lourd/)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('radio', { name: 'Volume 1' }))
    expect(screen.getByText(/Une seule séance de ce type/)).toBeInTheDocument()
  })
})
