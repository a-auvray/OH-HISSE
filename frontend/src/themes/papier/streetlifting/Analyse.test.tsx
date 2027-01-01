import { fireEvent, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { rendre } from '../../../test/rendu'
import { AnalysePapier } from './Analyse'

const point = (date: string, e1rm: number, tonnage: number) => ({
  date,
  e1rm_lest_kg: e1rm,
  tonnage_kg: tonnage,
  series: 4,
  reps: 12,
  rpe_moyen: 8,
})

describe('Analyse, thème Papier', () => {
  beforeEach(() => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (requete) => {
      const url = requete instanceof Request ? requete.url : String(requete)
      if (url.includes('/evolution/')) {
        return Response.json([
          point('2026-11-04', 35.5, 1900),
          point('2026-11-12', 40, 2100),
          point('2026-11-21', 41.5, 2200),
        ])
      }
      return Response.json([
        { id: 1, nom: 'Traction' },
        { id: 2, nom: 'Dips' },
      ])
    })
  })

  it('résume le 1RM, le meilleur et la progression', async () => {
    rendre(<AnalysePapier />)

    // Le dernier 1RM est aussi le meilleur : le chiffre une fois, la phrase dit le reste.
    expect(await screen.findAllByText('+41,5 kg', { selector: 'dd' })).toHaveLength(1)
    expect(document.querySelector('[data-reponse]')).toHaveTextContent(
      'Oui, +6 kg depuis le 4 nov. C’est ton record.',
    )
  })

  it('écrit le 1RM d’un exercice à charge externe sans « + » ni lest, la progression gardant son signe', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (requete) => {
      const url = requete instanceof Request ? requete.url : String(requete)
      if (url.includes('/evolution/')) {
        return Response.json([point('2026-11-04', 120, 9000), point('2026-11-21', 126.5, 9500)])
      }
      return Response.json([{ id: 4, nom: 'Développé couché', categorie: 'principal', charge_externe: true }])
    })
    rendre(<AnalysePapier />)

    expect(await screen.findAllByText('126,5 kg', { selector: 'dd' })).toHaveLength(1)
    expect(document.querySelector('[data-reponse]')).toHaveTextContent('Oui, +6,5 kg depuis le 4 nov.')
    expect(screen.getByText(/1RM estimé · kg à la barre/)).toBeInTheDocument()
    expect(screen.queryByText(/lest/)).not.toBeInTheDocument()
  })

  it('offre une miniature par grandeur et met la choisie sur la planche', async () => {
    rendre(<AnalysePapier />)
    await screen.findAllByText('+41,5 kg', { selector: 'dd' })

    const rail = screen.getByRole('list', { name: 'Grandeurs' })
    expect(rail.querySelectorAll('button')).toHaveLength(6)
    expect(screen.getByText(/1RM estimé · kg de lest/)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Tonnage/ }))

    expect(screen.getByText(/Tonnage · kg/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Tonnage/ })).toHaveAttribute('aria-pressed', 'true')
  })

  it('change d’exercice et de période', async () => {
    rendre(<AnalysePapier />)
    await screen.findAllByText('+41,5 kg', { selector: 'dd' })

    fireEvent.click(screen.getByRole('radio', { name: 'Dips' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Mois' }))

    expect(screen.getByRole('radio', { name: 'Dips' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('radio', { name: 'Mois' })).toHaveAttribute('aria-checked', 'true')
  })

  it('ne relie que des séances du même type, au choix', async () => {
    const seance = (date: string, nature: string, format: string, charge_max_kg: number) => ({
      ...point(date, 40, 2000),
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
    rendre(<AnalysePapier />)
    fireEvent.click(await screen.findByRole('button', { name: /Charge réelle/ }))

    const types = await screen.findByRole('radiogroup', { name: 'Type de séance' })
    expect(types).toHaveTextContent('Cluster 2Volume 1')
    expect(screen.getByRole('radio', { name: 'Cluster 2' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByText(/est-ce que je mets plus lourd/)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('radio', { name: 'Volume 1' }))
    expect(screen.getByText(/Une seule séance de ce type/)).toBeInTheDocument()
  })
})
