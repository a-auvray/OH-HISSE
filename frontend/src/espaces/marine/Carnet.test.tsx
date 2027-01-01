import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import type { Sortie, Spot } from '../../api/types'
import { rendre } from '../../test/rendu'
import { Carnet } from './Carnet'

const sortie = (id: number, champs: Partial<Sortie> = {}): Sortie =>
  ({
    id,
    type: 'baignade',
    debut: `2026-12-${10 + id}T17:40:00Z`,
    duree_min: 10 + id,
    spot: 'Ouistreham',
    spot_id: 1,
    eau_c: 11.1,
    note: `Note ${id}`,
    ressenti: 8,
    danger: 'vert',
    tempete: false,
    conditions_relevees: true,
    ...champs,
  }) as unknown as Sortie

const simuler = (sorties: Sortie[]) =>
  vi
    .spyOn(globalThis, 'fetch')
    .mockImplementation(
      async () => new Response(JSON.stringify(sorties), { headers: { 'Content-Type': 'application/json' } }),
    )

const SPOTS = [{ id: 1, nom: 'Ouistreham' }] as unknown as Spot[]

describe('le carnet', () => {
  it('montre une ligne par sortie, la dernière ouverte, les autres à un geste', async () => {
    simuler([sortie(2), sortie(1)])
    rendre(<Carnet spots={SPOTS} />)

    expect(await screen.findByRole('heading', { name: '2 sorties' })).toBeInTheDocument()
    const recente = screen.getByText('« Note 2 »')
    await waitFor(() => expect(recente).toBeVisible())
    expect(screen.getByText('« Note 1 »')).not.toBeVisible()
    // Le danger et le ressenti se lisent sans ouvrir.
    await waitFor(() =>
      screen.getAllByRole('img', { name: 'Niveau vert' }).forEach((p) => expect(p).toBeVisible()),
    )

    const titre = screen.getByText(/11 min/)
    await userEvent.click(titre)
    const ligne = titre.closest('details')!
    expect(within(ligne).getByText('« Note 1 »')).toBeVisible()
    expect(within(ligne).getByText('Eau 11,1 °C')).toBeVisible()
    expect(within(ligne).getByText('Conditions relevées par Open-Meteo')).toBeVisible()
    await userEvent.click(within(ligne).getByRole('button', { name: 'Modifier' }))
    expect(screen.getByLabelText('Durée (min)')).toHaveValue('11')
  })

  it('vide, explique ce qu’il retient', async () => {
    simuler([])
    rendre(<Carnet spots={SPOTS} />)
    expect(await screen.findByText(/relevés automatiquement/)).toBeVisible()
    expect(screen.getByRole('button', { name: '+ Noter une sortie' })).toBeVisible()
  })
})
