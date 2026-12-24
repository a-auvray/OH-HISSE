import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { aujourdhui } from '../../commun/format'
import { SemaineDeNuits } from './SemaineDeNuits'

describe('la semaine à côté de la saisie', () => {
  it('relit les nuits quand l’état du jour est relu', async () => {
    let heures = 6
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      Response.json([{ id: 1, date: aujourdhui(), heures, qualite: null }]),
    )
    const { rerender } = render(<SemaineDeNuits instant="a" />)
    expect(await screen.findByRole('button', { name: / : 6 h$/ })).toBeInTheDocument()

    heures = 8.25
    rerender(<SemaineDeNuits instant="b" />)
    expect(await screen.findByRole('button', { name: / : 8 h 15$/ })).toBeInTheDocument()
  })

  it('le dit quand les nuits n’ont pas pu être lues', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({}, { status: 500 }))
    render(<SemaineDeNuits instant="a" />)

    expect(await screen.findByRole('alert')).toHaveTextContent('n’ont pas pu être lues')
  })
})
