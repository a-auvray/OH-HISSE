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

const TEST_PREVU = {
  ...PREVUE,
  rang_modele: 7,
  titre: 'Test 1RM Traction',
  type_seance: 'test',
  consigne: 'TEST 1RM : montée 30x3, 45, puis 47.5',
  echauffement: [
    { exercice_id: 1, exercice: 'T', series: 1, reps: 3, charge_kg: 30, charge_externe: false },
    { exercice_id: 1, exercice: 'T', series: 1, reps: 1, charge_kg: 45, charge_externe: false },
  ],
  exercices: [{ exercice_id: 1, series: 1, reps: 1, rpe_cible: 9, charge_kg: 47.5 }],
}

function Arrivee() {
  return <p data-testid="arrivee">{JSON.stringify(useLocation().state)}</p>
}

describe('Calendrier', () => {
  beforeEach(() => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (requete) => {
      const url = requete instanceof Request ? requete.url : String(requete)
      if (url.includes('/planning')) return Response.json([PREVUE, TEST_PREVU])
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
    // Une série normale dit sa prise une fois.
    expect(lignes[2]).toHaveTextContent('prise neutre')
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

  it('dit pourquoi une charge n’est plus celle du programme', async () => {
    const raison = '5 % de moins que ton programme : 2 séances plus dures que prévu (8/12 et 21/12)'
    const [ligne] = PREVUE.exercices
    const adaptee = {
      ...PREVUE,
      adaptations: [raison],
      exercices: [{ ...ligne, charge_kg: 25, charge_ecrite_kg: 30 }],
    }
    vi.mocked(globalThis.fetch).mockImplementation(async (requete) => {
      const url = requete instanceof Request ? requete.url : String(requete)
      return Response.json(url.includes('/planning') ? [adaptee] : [])
    })
    rendreCalendrier()

    await userEvent.click(await screen.findByRole('button', { name: /Traction 4×3/ }))

    const dialogue = screen.getByRole('dialog')
    expect(dialogue).toHaveTextContent('4 × 3 · +25 kg · RPE 7 (écrit : +30 kg)')
    expect(within(dialogue).getByText(raison)).toBeInTheDocument()
  })

  it('donne au test 1RM son type, le même titre partout, et sa montée en charge à part', async () => {
    rendreCalendrier()

    const case_ = await screen.findByRole('button', { name: /Test 1RM Traction/ })
    expect(case_).toHaveAttribute('data-type', 'test')
    expect(screen.getByRole('list', { name: 'Légende' })).toHaveTextContent('Test 1RM')

    await userEvent.click(case_)
    const panneau = screen.getByRole('dialog', { name: 'Séance prévue : Test 1RM Traction' })
    expect(within(panneau).getByRole('heading')).toHaveTextContent('Test 1RM Traction')
    expect(panneau).toHaveTextContent('Test 1RM · Pic avant max')
    expect(panneau).toHaveTextContent('Échauffement, montée en charge : T 3 reps à +30 kg ; 1 rep à +45 kg')
    expect(within(panneau).getAllByRole('listitem')).toHaveLength(1)
    expect(within(panneau).getByRole('listitem')).toHaveTextContent('1 × 1 · +47,5 kg')
  })
})
