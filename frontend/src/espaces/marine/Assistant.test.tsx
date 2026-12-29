import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import type { Assistant as Donnees, Niveau } from '../../api/types'
import { rendre } from '../../test/rendu'
import { Assistant } from './Assistant'

const creneau = (jour: number, niveau: Niveau, raisons: string[] = []): Donnees['creneaux'][number] =>
  ({
    debut: `2026-12-${jour}T12:00:00Z`,
    fin: `2026-12-${jour}T12:30:00Z`,
    danger: { niveau, raisons: raisons.map((texte) => ({ niveau, texte })) },
    atouts: [`Atout du ${jour}`],
    reserves: [],
  }) as unknown as Donnees['creneaux'][number]

const GESTES = ['Entre dans l’eau lentement.', 'Sors dès que tes doigts n’obéissent plus.']

function simuler(creneaux: Donnees['creneaux']) {
  const donnees = {
    creneaux,
    jours_depuis_derniere_sortie: 3,
    recuperation_active: null,
    recommandations: {
      reprise: false,
      durees: { conseille_min: 15, maximum_min: 25, texte: 'Eau à 11 °C : 15 min conseillées.' },
      tenue: ['Bonnet néoprène', 'Un en-cas sucré'],
      sens: { sens: "vers l'est", texte: 'Pars vers l’est et reviens porté.' },
      gestes: GESTES,
    },
  }
  vi.spyOn(globalThis, 'fetch').mockImplementation(
    async () => new Response(JSON.stringify(donnees), { headers: { 'Content-Type': 'application/json' } }),
  )
}

describe('l’assistant', () => {
  it('donne le meilleur moment, et les autres en lignes qu’on touche', async () => {
    simuler([creneau(29, 'vert'), creneau(30, 'vert')])
    rendre(<Assistant spotId={1} />)

    // Les créneaux montent en fondu : on attend qu'ils soient là.
    const atout = await screen.findByText('Atout du 29')
    await waitFor(() => expect(atout).toBeVisible())
    expect(screen.getByText('Atout du 30')).not.toBeVisible()
    await userEvent.click(screen.getByText(/13:00 → 13:30/, { selector: 'summary *' }))
    await waitFor(() => expect(screen.getByText('Atout du 30')).toBeVisible())
  })

  it('garde sous les yeux le temps dans l’eau et le sens de nage ; le sac et les gestes sont à un geste', async () => {
    simuler([creneau(29, 'vert')])
    rendre(<Assistant spotId={1} />)

    expect(await screen.findByText('Temps dans l’eau')).toBeVisible()
    expect(screen.getByText(/25 au plus/)).toBeVisible()
    expect(screen.getByText('Eau à 11 °C : 15 min conseillées.')).toBeVisible()
    expect(screen.getByText('Pars vers l’est et reviens porté.')).toBeVisible()

    expect(screen.getByText(GESTES[0]!)).not.toBeVisible()
    await userEvent.click(screen.getByText('Les 2 gestes de sécurité'))
    expect(screen.getByText(GESTES[0]!)).toBeVisible()
  })

  it('compte ce qui est dans le sac, et ne le vide pas quand on change la durée', async () => {
    simuler([creneau(29, 'vert')])
    rendre(<Assistant spotId={1} />)

    await userEvent.click(await screen.findByText('À emporter'))
    expect(screen.getByText('0 sur 2')).toBeVisible()
    await userEvent.click(screen.getByLabelText('Bonnet néoprène'))
    expect(screen.getByText('1 sur 2')).toBeVisible()

    await userEvent.click(screen.getByRole('radio', { name: '45 min' }))
    expect(await screen.findByText('1 sur 2')).toBeVisible()
  })

  it.each([
    ['rien n’est vert', [creneau(29, 'rouge', ['Vent fort'])]],
    ['il n’y a aucun créneau', []],
  ])('laisse la sécurité ouverte quand %s', async (_, creneaux) => {
    simuler(creneaux)
    rendre(<Assistant spotId={1} />)

    expect(await screen.findByText(GESTES[0]!)).toBeVisible()
    expect(screen.getByText('Un en-cas sucré')).not.toBeVisible()
  })

  it('dit d’emblée pourquoi un autre créneau n’est pas vert', async () => {
    simuler([creneau(29, 'vert'), creneau(30, 'rouge', ['Rafales à 45 km/h'])])
    rendre(<Assistant spotId={1} />)

    const raison = await screen.findByText('Rafales à 45 km/h')
    await waitFor(() => expect(raison).toBeVisible())
    const ligne = raison.closest('details')!
    expect(within(ligne).getByText('Rouge')).toBeVisible()
  })
})
