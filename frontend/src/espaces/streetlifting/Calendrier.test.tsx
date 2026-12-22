import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes, useLocation } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { aujourdhui } from '../../commun/format'
import { rendre } from '../../test/rendu'
import { Calendrier } from './Calendrier'

const JOUR = aujourdhui()

const SERIE = { exercice_id: 1, ordre: 0, reps: 3, lest_kg: 30, rpe: 10, echec: false, prise: null }

const FAITE = {
  id: 1,
  date: JOUR,
  nom: 'Tractions 5X5 PDC',
  titre: 'Traction 5×5 PDC',
  type_seance: 'poids_de_corps',
  ressenti: null,
  note: null,
  bloc_id: null,
  rang_modele: null,
  series: [
    { ...SERIE, id: 1, methode: 'cluster', echec: true, prises: ['pronation', 'pronation', 'supination'] },
    { ...SERIE, id: 2, methode: 'cluster', prise: 'pronation' },
    { ...SERIE, id: 3, reps: 5, prise: 'neutre' },
  ],
  renfo: [],
  records: [],
  poids_du_corps_kg: null,
  poids_a_jour: false,
}

const PREVUE = {
  bloc_id: 4,
  bloc_nom: 'Pic avant max',
  rang_modele: 1,
  date: JOUR,
  date_fin: null,
  titre: 'Traction 4×3',
  type_seance: 'force',
  consigne: 'LOURD pronation : 4 clusters de 3×1 @ 30 kg',
  exercices: [{ exercice_id: 1, series: 4, reps: 3, rpe_cible: 7, charge_kg: 30 }],
}

function Arrivee() {
  return <p data-testid="arrivee">{JSON.stringify(useLocation().state)}</p>
}

describe('Calendrier', () => {
  beforeEach(() => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (requete) => {
      const url = requete instanceof Request ? requete.url : String(requete)
      if (url.includes('/planning')) return Response.json([PREVUE])
      if (url.includes('/seances')) return Response.json([FAITE])
      if (url.includes('/exercices')) {
        return Response.json([{ id: 1, nom: 'Traction lestée', charge_externe: false }])
      }
      return Response.json([])
    })
  })

  const rendreCalendrier = () =>
    rendre(
      <Routes>
        <Route path="/" element={<Calendrier />} />
        <Route path="/streetlifting/saisie" element={<Arrivee />} />
      </Routes>,
    )

  it('distingue la séance faite de la séance prévue, chacune avec son type', async () => {
    rendreCalendrier()

    const faite = await screen.findByRole('button', { name: /Traction 5×5 PDC/ })
    const prevue = await screen.findByRole('button', { name: /Traction 4×3/ })

    expect(faite).toHaveAttribute('data-etat', 'faite')
    expect(faite).toHaveAttribute('data-type', 'poids_de_corps')
    expect(prevue).toHaveAttribute('data-etat', 'prevue')
    expect(prevue).toHaveAttribute('data-type', 'force')
    expect(screen.getByRole('list', { name: 'Légende' })).toHaveTextContent('Prévue (pointillé)')
  })

  it('montre la prise de chaque répétition des clusters, et l’échec comme avant', async () => {
    rendreCalendrier()

    await userEvent.click(await screen.findByRole('button', { name: /Traction 5×5 PDC/ }))
    const lignes = within(screen.getByRole('dialog')).getAllByRole('listitem')

    expect(lignes[0]).toHaveTextContent('3 × +30 kgRPE 10échecpronation · pronation · supination')
    expect(lignes[1]).toHaveTextContent('pronation · pronation · pronation')
    // Une série normale garde son affichage.
    expect(lignes[2]).not.toHaveTextContent('neutre')
  })

  it('ouvre une séance prévue et permet de la faire, rattachée à son bloc', async () => {
    rendreCalendrier()

    await userEvent.click(await screen.findByRole('button', { name: /Traction 4×3/ }))
    const dialogue = screen.getByRole('dialog', { name: 'Séance prévue : Traction 4×3' })
    expect(dialogue).toHaveTextContent('4 × 3 · +30 kg · RPE 7')
    expect(dialogue).toHaveTextContent('LOURD pronation')

    await userEvent.click(screen.getByRole('button', { name: 'Faire cette séance' }))

    expect(screen.getByTestId('arrivee')).toHaveTextContent('"bloc_id":4')
  })
})
