import { screen, within } from '@testing-library/react'
import type { ComponentType } from 'react'
import { Route, Routes } from 'react-router'
import { describe, expect, it, vi } from 'vitest'

import { rendre } from '../../test/rendu'
import { EspaceObjectifsCommun } from '../../themes/espacesCommuns'
import { Coque as CoqueEstampe } from '../../themes/estampe/Coque'
import { Coque as CoqueMatiere } from '../../themes/matiere/Coque'
import { EspaceObjectifsPapier } from '../../themes/papier/espaces/EspaceObjectifs'
import { EspaceObjectifs } from './EspaceObjectifs'
import { MaxReels } from './MaxReels'

const ESPACES: Record<string, ComponentType> = {
  classique: EspaceObjectifs,
  papier: EspaceObjectifsPapier,
  estampe: () => <EspaceObjectifsCommun Coque={CoqueEstampe} />,
  matiere: () => <EspaceObjectifsCommun Coque={CoqueMatiere} />,
}

const levee = (charge_kg: number, reps: number, date: string, bloc: string | null = null) => ({
  charge_kg,
  reps,
  rpe: 9,
  date,
  seance_id: Number(date.replaceAll('-', '')),
  bloc,
})

function servir(corps: unknown, status = 200) {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json(corps, { status }))
}

describe('MaxReels', () => {
  it('dit la charge, la date et le programme, et les max battus', async () => {
    servir([
      {
        exercice_id: 1,
        exercice: 'Traction lestée',
        charge_externe: false,
        actuel: levee(47.5, 1, '2027-01-02', 'Force traction'),
        precedents: [levee(40, 1, '2026-10-01')],
        plus_lourde: null,
      },
    ])
    rendre(<MaxReels />)

    const carte = within(await screen.findByRole('article', { name: 'Traction lestée' }))
    expect(carte.getByText('+47,5 kg')).toBeInTheDocument()
    expect(carte.getByText(/2 janvier/)).toBeInTheDocument()
    expect(carte.getByText('Ressenti, programme et max précédents')).toBeInTheDocument()
    expect(carte.getByText('RPE 9, Force traction.')).toBeInTheDocument()
    expect(carte.getByRole('row', { name: /\+40 kg.*1.*octobre.*Hors programme/ })).toBeInTheDocument()
    expect(screen.queryByText(/estimé \+/)).not.toBeInTheDocument()
  })

  it('étiquette un cluster et le montre à part de la série classique', async () => {
    servir([
      {
        exercice_id: 1,
        exercice: 'Traction lestée',
        charge_externe: false,
        actuel: null,
        precedents: [],
        plus_lourde: levee(22, 5, '2026-12-01'),
        plus_lourde_coupee: { ...levee(30, 3, '2026-12-08'), methode: 'cluster' },
      },
    ])
    rendre(<MaxReels />)

    const carte = await screen.findByRole('article', { name: 'Traction lestée' })
    expect(carte).toHaveTextContent(/\+22 kg × 5Pas encore de max\. Ton plus lourd, le 1 déc./)
    const detail = within(carte).getByText('Ressenti, programme et cluster').closest('details')!
    expect(detail).not.toHaveAttribute('open')
    expect(detail).toHaveTextContent(/RPE 9, hors programme\. En série classique/)
    expect(carte).toHaveTextContent(/Cluster \+30 kg × 3 à RPE 9, .*8 décembre.*n’ont pas été enchaînées/)
    expect(screen.getByText(/petites pauses entre les répétitions/)).toBeInTheDocument()
  })

  it('sans répétition unique, pas de max : seulement le plus lourd soulevé', async () => {
    servir([
      {
        exercice_id: 4,
        exercice: 'Développé couché',
        charge_externe: true,
        actuel: null,
        precedents: [],
        plus_lourde: levee(85, 3, '2026-12-12'),
      },
    ])
    rendre(<MaxReels />)

    const carte = await screen.findByRole('article', { name: 'Développé couché' })
    expect(carte).toHaveTextContent('85 kg × 3Pas encore de max. Ton plus lourd, le 12 déc.')
    expect(carte).toHaveTextContent('RPE 9, hors programme. En série classique.')
    expect(carte).toHaveTextContent('Aucune répétition unique enregistrée')
  })

  it.each(Object.entries(ESPACES))('est le troisième onglet d’Objectifs (%s)', async (_, Espace) => {
    servir([])
    rendre(
      <Routes>
        <Route path="/objectifs/*" element={<Espace />} />
      </Routes>,
      { adresse: '/objectifs/max' },
    )

    expect(await screen.findByRole('heading', { name: 'Mes max réels' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Max' })).toHaveAttribute('aria-current', 'page')
    const liens = screen.getAllByRole('link').map((l) => l.textContent)
    expect(liens.indexOf('Max')).toBe(liens.indexOf('Blocs') + 1)
  })

  it('sans séance, le dit', async () => {
    servir([])
    rendre(<MaxReels />)
    expect(await screen.findByText(/Aucune séance enregistrée/)).toBeInTheDocument()
  })

  it('en erreur, le dit aussi', async () => {
    servir({ detail: 'Panne.' }, 500)
    rendre(<MaxReels />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Panne.')
  })
})
