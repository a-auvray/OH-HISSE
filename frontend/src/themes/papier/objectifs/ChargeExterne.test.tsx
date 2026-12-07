import { fireEvent, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { rendre } from '../../../test/rendu'
import { ObjectifsPapier } from './Objectifs'

const objectif = (
  id: number,
  titre: string,
  principal: boolean,
  pourcentage: number,
  e1rm: number,
  cible: number,
  exercice: string,
  externe: boolean,
) => ({
  id,
  titre,
  type: 'max',
  exercice_id: 1,
  exercice,
  charge_externe: externe,
  valeur_cible_kg: cible,
  date_cible: '2027-03-15',
  principal,
  statut: 'en_cours',
  jours_restants: 112,
  blocs: [],
  progression: { e1rm_lest_kg: e1rm, le: '2026-11-21', pourcentage, cible_atteinte: false },
})

const EXERCICES = [
  { id: 1, nom: 'Tractions', categorie: 'principal', charge_externe: false },
  { id: 2, nom: 'Développé couché', categorie: 'principal', charge_externe: true },
  { id: 3, nom: 'Gainage', categorie: 'renfo', charge_externe: false },
]

function servir(objectifs: unknown[]) {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (requete) => {
    const url = requete instanceof Request ? requete.url : String(requete)
    return url.includes('/exercices') ? Response.json(EXERCICES) : Response.json(objectifs)
  })
}

describe('Objectifs, thème Papier : charge externe', () => {
  beforeEach(() => vi.restoreAllMocks())

  it('écrit la cible et le 1RM d’un développé à la barre, sans « + » ni « lest »', async () => {
    servir([objectif(1, 'Développé couché à 140 kg', true, 87, 121.5, 140, 'Développé couché', true)])
    rendre(<ObjectifsPapier />)
    const fiche = await screen.findByRole('region', { name: 'Objectif principal' })

    expect(within(fiche).getByText('140 kg à la barre')).toBeInTheDocument()
    expect(within(fiche).getByText(/^121,5 kg \(le /)).toBeInTheDocument()
    expect(fiche.textContent).not.toMatch(/lest|\+/)
    // La drisse : cible et valeur de la pince, sans signe.
    expect(within(fiche).getByText('140 kg')).toBeInTheDocument()
    expect(within(fiche).getByText('121,5')).toBeInTheDocument()
  })

  it('écrit les autres objectifs selon leur exercice', async () => {
    servir([
      objectif(1, 'Traction +50 kg', true, 64, 41.5, 50, 'Tractions', false),
      objectif(2, 'Soulevé de terre à 200 kg', false, 50, 100, 200, 'Soulevé de terre', true),
      objectif(3, 'Dips +70 kg', false, 71, 49.7, 70, 'Dips', false),
    ])
    rendre(<ObjectifsPapier />)
    const autres = await screen.findByRole('region', { name: 'Autres objectifs' })

    expect(within(autres).getByText('100 / 200 kg · Soulevé de terre')).toBeInTheDocument()
    expect(within(autres).getByText('+49,7 / 70 kg · Dips')).toBeInTheDocument()
    // Les drisses : cible et pince.
    expect(within(autres).getByText('200 kg')).toBeInTheDocument()
    expect(within(autres).getByText('100')).toBeInTheDocument()
    expect(within(autres).getByText('+70 kg')).toBeInTheDocument()
    expect(within(autres).getByText('+49,7')).toBeInTheDocument()
  })

  it('garde le lest pour un exercice au poids du corps', async () => {
    servir([objectif(1, 'Traction +50 kg', true, 64, 41.5, 50, 'Tractions', false)])
    rendre(<ObjectifsPapier />)
    const fiche = await screen.findByRole('region', { name: 'Objectif principal' })

    expect(within(fiche).getByText('+50 kg de lest')).toBeInTheDocument()
    expect(within(fiche).getByText(/^\+41,5 kg \(le /)).toBeInTheDocument()
    expect(within(fiche).getByText('+50 kg')).toBeInTheDocument()
    expect(within(fiche).getByText('+41,5')).toBeInTheDocument()
    expect(fiche.textContent).not.toContain('à la barre')
  })

  it('adapte le formulaire à l’exercice choisi et écarte le renfo', async () => {
    servir([objectif(1, 'Traction +50 kg', true, 64, 41.5, 50, 'Tractions', false)])
    rendre(<ObjectifsPapier />)
    await screen.findByRole('region', { name: 'Objectif principal' })
    fireEvent.click(screen.getByRole('button', { name: '+ Nouvel objectif' }))

    expect(await screen.findByText('Cible (kg de lest)')).toBeInTheDocument()
    expect(screen.getByPlaceholderText('55 kg de lest aux tractions')).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Gainage' })).not.toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Mouvement'), { target: { value: '2' } })

    expect(screen.getByText('Cible (kg à la barre)')).toBeInTheDocument()
    expect(screen.queryByText('Cible (kg de lest)')).not.toBeInTheDocument()
    expect(screen.getByPlaceholderText('Développé couché à 140 kg')).toBeInTheDocument()
    expect(screen.getByPlaceholderText('140')).toBeInTheDocument()
  })
})
