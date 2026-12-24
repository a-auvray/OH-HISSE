import { fireEvent, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { rendre } from '../../test/rendu'
import { derniersJours } from './etat'
import { Sommeil } from './Sommeil'

const ilYA = (jours: number) => derniersJours(jours + 1)[0] as string

describe('Sommeil', () => {
  let reponse: () => Response

  beforeEach(() => {
    // La nuit d'il y a 30 jours est renvoyée par l'API mais n'est pas sur le graphique des 30 jours.
    const nuits = [
      { id: 1, date: ilYA(30), heures: 1, qualite: null },
      { id: 2, date: ilYA(20), heures: 5, qualite: null },
      { id: 3, date: ilYA(10), heures: 9, qualite: null },
      { id: 4, date: ilYA(0), heures: 7.5, qualite: 4 },
    ]
    reponse = () => Response.json(nuits)
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => reponse())
  })

  it('ne compte que les nuits montrées', async () => {
    rendre(<Sommeil />)

    expect(await screen.findByText('Moyenne sur 30 jours')).toBeInTheDocument()
    expect(screen.getByText('7,2 h')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: / : / })).toHaveLength(3)
  })

  it('passe à 14 ou 7 nuits, en gardant les durées ouvertes', async () => {
    rendre(<Sommeil />)
    fireEvent.click(await screen.findByRole('button', { name: / : 7 h 30$/ }))

    fireEvent.click(screen.getByRole('button', { name: '14 nuits' }))
    expect(screen.getByText('Moyenne sur 14 jours')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: / : / })).toHaveLength(2)

    fireEvent.click(screen.getByRole('button', { name: '7 nuits' }))
    expect(screen.getAllByRole('button', { name: / : / })).toHaveLength(1)
    expect(screen.getAllByTitle('Pas notée')).toHaveLength(6)
    expect(screen.getByRole('button', { name: / : 7 h 30$/ })).toHaveAttribute('aria-pressed', 'true')
  })

  it('dit que les nuits n’ont pas pu être lues', async () => {
    reponse = () => Response.json({ detail: 'Nuits indisponibles.' }, { status: 500 })
    rendre(<Sommeil />)

    expect(await screen.findByRole('alert')).toBeInTheDocument()
  })

  it('reste lisible sans aucune nuit', async () => {
    reponse = () => Response.json([])
    rendre(<Sommeil />)

    expect(await screen.findByText('—')).toBeInTheDocument()
    expect(screen.queryByText(/Touche une nuit/)).not.toBeInTheDocument()
  })
})
