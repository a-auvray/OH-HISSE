import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ComponentType } from 'react'
import { Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { FournisseurTheme } from '../../themes/FournisseurTheme'
import { rendre } from '../../test/rendu'
import { EspaceStreetliftingLarge } from '../../themes/large/espaces'
import { EspaceStreetliftingPapier } from '../../themes/papier/espaces/EspaceStreetlifting'

const ESPACES: Record<string, ComponentType> = {
  large: EspaceStreetliftingLarge,
  papier: EspaceStreetliftingPapier,
}

describe.each(Object.entries(ESPACES))('Streetlifting s’ouvre sur le calendrier (%s)', (_, Espace) => {
  beforeEach(() => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (requete) => {
      const url = requete instanceof Request ? requete.url : String(requete)
      if (url.includes('/marine/')) return Response.json({}, { status: 404 })
      return url.includes('/seance-du-jour')
        ? Response.json({ bloc: null, nom: null, poids: null, propositions: [], message: 'Aucun bloc.' })
        : Response.json([])
    })
  })

  const ouvrir = (adresse: string) =>
    rendre(
      <Routes>
        <Route
          path="/streetlifting/*"
          element={
            <FournisseurTheme>
              <Espace />
            </FournisseurTheme>
          }
        />
      </Routes>,
      { adresse },
    )

  it.each(['/streetlifting', '/streetlifting/calendrier'])('à l’adresse %s', async (adresse) => {
    ouvrir(adresse)

    expect(await screen.findByLabelText('Séances du mois')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Calendrier' })).toHaveAttribute('aria-current', 'page')
    expect(screen.queryByText('Aucun bloc.')).not.toBeInTheDocument()
  })

  it('garde la séance du jour dans son onglet', async () => {
    ouvrir('/streetlifting')

    await userEvent.click(await screen.findByRole('link', { name: 'Séance du jour' }))

    expect(await screen.findByText('Aucun bloc.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Calendrier' })).not.toHaveAttribute('aria-current')
  })
})
