import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { rendre } from '../../test/rendu'
import { Saisie } from './Saisie'

const exercice = (id: number, slug: string, nom: string, categorie: string, charge_externe = false) => ({
  id,
  slug,
  nom,
  categorie,
  charge_externe,
})

const EXERCICES = [
  exercice(1, 'traction', 'Traction lestée', 'principal'),
  exercice(2, 'dips', 'Dips lestés', 'principal'),
  exercice(4, 'developpe-couche', 'Développé couché', 'principal', true),
  exercice(5, 'souleve-de-terre', 'Soulevé de terre', 'principal', true),
  exercice(6, 'curl', 'Curl', 'renfo', true),
  exercice(11, 'traction-pdc', 'Traction poids de corps', 'poids_de_corps'),
  exercice(12, 'pompes', 'Pompes', 'poids_de_corps'),
  exercice(13, 'squat-pdc', 'Squat poids de corps', 'poids_de_corps'),
]

const ENREGISTREE = {
  id: 9,
  date: '2026-12-07',
  nom: 'Test',
  ressenti: null,
  note: null,
  bloc_id: null,
  rang_modele: null,
  series: [],
  renfo: [],
  poids_du_corps_kg: 75,
  poids_a_jour: true,
  records: [],
  impact: [{ code: 'dos', nom: 'Dos', series_equivalentes: 4.25 }],
}

type Corps = { series: Record<string, unknown>[]; renfo: unknown[]; nom: string | null }

describe('Saisie par modules', () => {
  let envois: Corps[]
  let exercices = EXERCICES

  beforeEach(() => {
    localStorage.clear()
    envois = []
    exercices = EXERCICES
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (requete) => {
      const r = requete instanceof Request ? requete : new Request(String(requete))
      if (r.method === 'POST') {
        envois.push((await r.json()) as Corps)
        return Response.json(ENREGISTREE, { status: 201 })
      }
      if (r.url.includes('/streetlifting/blocs')) return Response.json([])
      if (r.url.includes('/vie-courante/poids')) return Response.json({ kg: 75, a_jour: true })
      return Response.json(exercices)
    })
  })

  const ouvrir = async () => {
    rendre(
      <Routes>
        <Route path="*" element={<Saisie />} />
      </Routes>,
    )
    await screen.findByRole('button', { name: /\+ Force/ })
  }
  const module = (nom: string) => screen.getByRole('region', { name: nom })
  const valider = () => userEvent.click(screen.getByRole('button', { name: 'Valider la séance' }))

  it('commence vide, avec les quatre modules à un clic et des modèles', async () => {
    await ouvrir()

    const ajouts = screen.getAllByRole('button', { name: /^\+ (Force|Volume|Poids de corps|Test 1RM)/ })
    expect(ajouts).toHaveLength(4)
    expect(screen.getByRole('group', { name: 'Modèles de séance' })).toHaveTextContent('Poids de corps')
    expect(screen.queryByRole('region', { name: 'Force' })).not.toBeInTheDocument()
  })

  it('se dit commencée dès qu’il y a quelque chose à perdre, un module comme une note', async () => {
    await ouvrir()
    const saisie = screen.getByRole('button', { name: 'Valider la séance' }).closest('form')
    expect(saisie).not.toHaveAttribute('data-saisie')
    await userEvent.type(screen.getByLabelText('Note'), 'x')
    expect(saisie).toHaveAttribute('data-saisie')
    await userEvent.clear(screen.getByLabelText('Note'))
    expect(saisie).not.toHaveAttribute('data-saisie')
    await userEvent.click(screen.getByRole('button', { name: /\+ Force/ }))
    expect(saisie).toHaveAttribute('data-saisie')
  })

  it('recopie la première série dans les suivantes et envoie le module', async () => {
    await ouvrir()
    await userEvent.click(screen.getByRole('button', { name: /\+ Force/ }))

    await userEvent.type(within(module('Force')).getByLabelText('Répétitions, série 1'), '5')
    await userEvent.clear(within(module('Force')).getByLabelText('Lest, série 1'))
    await userEvent.type(within(module('Force')).getByLabelText('Lest, série 1'), '20')
    await valider()

    await waitFor(() => expect(envois).toHaveLength(1))
    expect(envois[0]?.series.map((s) => [s.reps, s.lest_kg, s.module])).toEqual([
      [5, 20, 'force'],
      [5, 20, 'force'],
      [5, 20, 'force'],
    ])
  })

  it('permet une séance au poids de corps seul, sans colonne de charge', async () => {
    await ouvrir()
    await userEvent.click(screen.getByRole('button', { name: /\+ Poids de corps/ }))

    const pdc = module('Poids de corps')
    expect(within(pdc).queryByLabelText('Lest, série 1')).not.toBeInTheDocument()
    await userEvent.selectOptions(within(pdc).getByLabelText('Prise, série 1'), 'neutre')
    await userEvent.type(within(pdc).getByLabelText('Répétitions, série 1'), '8')
    await valider()

    await waitFor(() => expect(envois).toHaveLength(1))
    expect(envois[0]?.series[0]).toMatchObject({
      exercice_id: 11,
      lest_kg: 0,
      prise: 'neutre',
      module: 'poids_de_corps',
    })
  })

  it('saisit un test 1RM : la montée en charge à part, puis la tentative', async () => {
    await ouvrir()
    await userEvent.click(screen.getByRole('button', { name: /\+ Test 1RM/ }))
    const test = within(module('Test 1RM'))

    expect(test.queryByLabelText('Méthode, exercice 1')).not.toBeInTheDocument()
    expect(test.getByLabelText('Type, série 1')).toHaveDisplayValue('Échauffement')
    expect(test.getByLabelText('Type, série 4')).toHaveDisplayValue('Tentative')
    await userEvent.type(test.getByLabelText('Lest, série 1'), '30')
    await userEvent.type(test.getByLabelText('Lest, série 4'), '47,5')
    await valider()

    await waitFor(() => expect(envois).toHaveLength(1))
    expect(envois[0]?.series.map((s) => [s.type_serie, s.reps, s.lest_kg, s.module])).toEqual([
      ['montee', 3, 30, 'test'],
      ['montee', 1, 0, 'test'],
      ['montee', 1, 0, 'test'],
      ['travail', 1, 47.5, 'test'],
    ])
  })

  it('note un maintien en secondes, et un échauffement hors test', async () => {
    await ouvrir()
    await userEvent.click(screen.getByRole('button', { name: /\+ Force/ }))
    await userEvent.type(screen.getByLabelText('Répétitions, série 1'), '5')
    await userEvent.selectOptions(screen.getByLabelText('Type, série 1'), 'Échauffement')
    await userEvent.selectOptions(screen.getByLabelText('Méthode, exercice 1'), 'maintien')
    // L'échauffement reste en répétitions, les séries de travail passent en secondes.
    expect(screen.getByLabelText('Répétitions, série 1')).toHaveValue('5')
    await userEvent.type(screen.getByLabelText('Secondes tenues, série 2'), '17')
    expect(screen.queryByRole('group', { name: 'Menton, série 2' })).not.toBeInTheDocument()
    await valider()
    expect(envois).toHaveLength(0) // la troisième n'a pas ses secondes

    await userEvent.type(screen.getByLabelText('Secondes tenues, série 3'), '12')
    await valider()
    await waitFor(() => expect(envois).toHaveLength(1))
    expect(envois[0]?.series.map((s) => [s.type_serie, s.reps, s.methode, s.duree_s])).toEqual([
      ['montee', 5, undefined, undefined],
      ['travail', 0, 'maintien', 17],
      ['travail', 0, 'maintien', 12],
    ])
  })

  it('note le passage du menton d’un geste, et l’efface du même', async () => {
    await ouvrir()
    await userEvent.click(screen.getByRole('button', { name: /\+ Force/ }))
    await userEvent.type(screen.getByLabelText('Répétitions, série 1'), '1')
    const menton = (serie: number) => within(screen.getByRole('group', { name: `Menton, série ${serie}` }))
    await userEvent.click(menton(1).getByRole('button', { name: 'Limite' }))
    await userEvent.click(menton(2).getByRole('button', { name: 'Non' }))
    await userEvent.click(menton(3).getByRole('button', { name: 'Oui' }))
    await userEvent.click(menton(3).getByRole('button', { name: 'Oui' }))
    expect(menton(1).getByRole('button', { name: 'Limite' })).toHaveAttribute('aria-pressed', 'true')
    await valider()
    await waitFor(() => expect(envois).toHaveLength(1))
    expect(envois[0]?.series.map((s) => s.menton)).toEqual(['limite', 'non', undefined])
  })

  it('demande la prise répétition par répétition dans un cluster, et garde la case échec', async () => {
    await ouvrir()
    await userEvent.click(screen.getByRole('button', { name: /\+ Force/ }))
    await userEvent.type(screen.getByLabelText('Répétitions, série 1'), '3')
    expect(screen.getByLabelText('Prise, série 1')).toBeInTheDocument()

    await userEvent.selectOptions(screen.getByLabelText('Méthode, exercice 1'), 'cluster')
    const prises = within(screen.getByRole('group', { name: 'Prises, série 1' }))
    for (const rep of [1, 2, 3]) {
      await userEvent.click(prises.getByRole('button', { name: `Répétition ${rep} : prise non précisée` }))
    }
    await userEvent.click(prises.getByRole('button', { name: 'Répétition 3 : pronation' }))
    await userEvent.click(screen.getByLabelText('Échec, série 1'))
    await valider()

    await waitFor(() => expect(envois).toHaveLength(1))
    expect(envois[0]?.series[0]).toMatchObject({
      methode: 'cluster',
      echec: true,
      prise: null,
      prises: ['pronation', 'pronation', 'supination'],
    })
  })

  it('compte l’isolation en séries seulement, dans le module Volume', async () => {
    await ouvrir()
    await userEvent.click(screen.getByRole('button', { name: /\+ Volume/ }))
    const volume = module('Volume')

    await userEvent.selectOptions(within(volume).getByLabelText('Exercice 1'), 'Curl')
    await userEvent.click(within(module('Volume')).getByRole('button', { name: 'Une série de plus' }))
    await valider()

    await waitFor(() => expect(envois).toHaveLength(1))
    expect(envois[0]?.series).toEqual([])
    expect(envois[0]?.renfo).toEqual([{ exercice_id: 6, series: 4 }])
  })

  it('marque un back-off sur la série voulue', async () => {
    await ouvrir()
    await userEvent.click(screen.getByRole('button', { name: /\+ Force/ }))
    await userEvent.type(screen.getByLabelText('Répétitions, série 1'), '3')

    await userEvent.selectOptions(screen.getByLabelText('Type, série 3'), 'Back-off')
    await valider()

    await waitFor(() => expect(envois).toHaveLength(1))
    expect(envois[0]?.series.map((s) => s.type_serie)).toEqual(['travail', 'travail', 'backoff'])
  })

  it('monte un top set et ses back-off, calculés sur la charge totale', async () => {
    await ouvrir()
    await userEvent.click(screen.getByRole('button', { name: /\+ Force/ }))
    await userEvent.type(screen.getByLabelText('Répétitions, série 1'), '3')

    await userEvent.click(screen.getByRole('button', { name: 'Top set + back-off' }))
    await userEvent.clear(screen.getByLabelText('Lest, série 1'))
    await userEvent.type(screen.getByLabelText('Lest, série 1'), '40')
    await valider()

    await waitFor(() => expect(envois).toHaveLength(1))
    expect(envois[0]?.series.map((s) => [s.type_serie, s.reps, s.lest_kg])).toEqual([
      ['travail', 3, 40],
      ['backoff', 5, 28.75],
      ['backoff', 5, 28.75],
      ['backoff', 5, 28.75],
    ])
  })

  it('referme un module, qui redevient son bouton à la même place', async () => {
    await ouvrir()
    await userEvent.click(screen.getByRole('button', { name: /\+ Volume/ }))

    await userEvent.click(screen.getByRole('button', { name: 'Retirer le module Volume' }))

    expect(screen.queryByRole('region', { name: 'Volume' })).not.toBeInTheDocument()
    const boutons = screen.getAllByRole('button', { name: /^\+ (Force|Volume|Poids de corps|Test 1RM)/ })
    expect(boutons.map((b) => b.getAttribute('data-module'))).toEqual([
      'force',
      'volume',
      'poids_de_corps',
      'test',
    ])
  })

  it('demande confirmation avant de jeter un module déjà noté', async () => {
    await ouvrir()
    await userEvent.click(screen.getByRole('button', { name: /\+ Force/ }))
    await userEvent.selectOptions(screen.getByLabelText('RPE, série 1'), '8')

    await userEvent.click(screen.getByRole('button', { name: 'Retirer le module Force' }))
    expect(screen.getByRole('region', { name: 'Force' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Confirmer : retirer Force' }))

    expect(screen.queryByRole('region', { name: 'Force' })).not.toBeInTheDocument()
  })

  it('pose un modèle en un clic', async () => {
    await ouvrir()

    await userEvent.click(screen.getByRole('button', { name: 'Poids de corps' }))
    await valider()

    await waitFor(() => expect(envois).toHaveLength(1))
    expect(envois[0]?.nom).toBe('Poids de corps')
    expect(envois[0]?.series).toHaveLength(12)
    expect(new Set(envois[0]?.series.map((s) => s.module))).toEqual(new Set(['poids_de_corps']))
  })

  it('montre les muscles sollicités quand le serveur les donne', async () => {
    await ouvrir()
    await userEvent.click(screen.getByRole('button', { name: 'Poids de corps' }))
    await valider()

    expect(await screen.findByText('Muscles sollicités (séries équivalentes)')).toBeInTheDocument()
    expect(screen.getByText('4,3')).toBeInTheDocument()
  })

  it('ne propose pas un module sans exercice (poids de corps absent du serveur)', async () => {
    exercices = EXERCICES.filter((e) => e.categorie !== 'poids_de_corps')
    await ouvrir()

    expect(screen.queryByRole('button', { name: /\+ Poids de corps/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /\+ Force/ })).toBeInTheDocument()
  })
})
