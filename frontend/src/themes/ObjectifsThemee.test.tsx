import { fireEvent, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { rendre } from '../test/rendu'
import { ObjectifsThemee } from './ObjectifsThemee'

const STYLES = {
  page: 'page',
  principal: 'principal',
  autres: 'autres',
}

const objectif = (
  id: number,
  titre: string,
  principal: boolean,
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
  progression: { e1rm_lest_kg: e1rm, le: '2026-11-21', pourcentage: 60, cible_atteinte: false },
})

const EXERCICES = [
  { id: 1, nom: 'Tractions', categorie: 'principal', charge_externe: false },
  { id: 2, nom: 'Développé couché', categorie: 'principal', charge_externe: true },
]

function servir(objectifs: unknown[]) {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (requete) => {
    const url = requete instanceof Request ? requete.url : String(requete)
    return url.includes('/exercices') ? Response.json(EXERCICES) : Response.json(objectifs)
  })
}

const Progression = () => <i />

describe('Objectifs des thèmes à feuille de style (Estampe, Matière)', () => {
  beforeEach(() => vi.restoreAllMocks())

  it('écrit un objectif au développé à la barre, sans « + » ni « lest »', async () => {
    servir([
      objectif(1, 'Développé couché à 140 kg', true, 121.5, 140, 'Développé couché', true),
      objectif(2, 'Soulevé de terre à 200 kg', false, 100, 200, 'Soulevé de terre', true),
    ])
    rendre(<ObjectifsThemee styles={STYLES} Progression={Progression} />)
    const fiche = await screen.findByRole('region', { name: 'Objectif principal' })

    expect(within(fiche).getByText('140 kg à la barre')).toBeInTheDocument()
    expect(within(fiche).getByText(/^121,5 kg \(le /)).toBeInTheDocument()
    expect(fiche.textContent).not.toMatch(/lest|\+/)

    const autres = screen.getByRole('region', { name: 'Autres objectifs' })
    expect(within(autres).getByText('100 / 200 kg · Soulevé de terre')).toBeInTheDocument()
    expect(autres.textContent).not.toMatch(/lest|\+/)
  })

  it('garde le lest pour les tractions', async () => {
    servir([
      objectif(1, 'Traction +50 kg', true, 41.5, 50, 'Tractions', false),
      objectif(2, 'Dips +70 kg', false, 49.7, 70, 'Dips', false),
    ])
    rendre(<ObjectifsThemee styles={STYLES} Progression={Progression} />)
    const fiche = await screen.findByRole('region', { name: 'Objectif principal' })

    expect(within(fiche).getByText('+50 kg de lest')).toBeInTheDocument()
    expect(within(fiche).getByText(/^\+41,5 kg \(le /)).toBeInTheDocument()
    expect(fiche.textContent).not.toContain('à la barre')
    const autres = screen.getByRole('region', { name: 'Autres objectifs' })
    expect(within(autres).getByText('+49,7 / 70 kg · Dips')).toBeInTheDocument()
  })

  it('parle de barre dans le formulaire pour un exercice à charge externe', async () => {
    servir([objectif(1, 'Traction +50 kg', true, 41.5, 50, 'Tractions', false)])
    rendre(<ObjectifsThemee styles={STYLES} Progression={Progression} />)
    await screen.findByRole('region', { name: 'Objectif principal' })
    fireEvent.click(screen.getByRole('button', { name: '+ Nouvel objectif' }))

    expect(await screen.findByText('Cible (kg de lest)')).toBeInTheDocument()
    expect(screen.getByPlaceholderText('55 kg de lest aux tractions')).toBeInTheDocument()
    expect(screen.getByPlaceholderText('55')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Mouvement'), { target: { value: '2' } })

    expect(screen.getByText('Cible (kg à la barre)')).toBeInTheDocument()
    expect(screen.getByPlaceholderText('Développé couché à 140 kg')).toBeInTheDocument()
    expect(screen.getByPlaceholderText('140')).toBeInTheDocument()
  })
})
