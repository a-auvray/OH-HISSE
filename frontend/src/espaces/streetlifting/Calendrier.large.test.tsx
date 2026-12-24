import { createEvent, fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ContexteTheme, type ContexteThemeValeur } from '../../themes/contexte'
import { rendre } from '../../test/rendu'
import { Calendrier } from './Calendrier'

/* Ce que le calendrier donne en plus au thème Le large : le compte du mois, les rubans, la fiche complète. */

const SERIE = {
  exercice_id: 1,
  ordre: 0,
  reps: 3,
  lest_kg: 30,
  rpe: null,
  echec: false,
  prise: null,
  type_serie: 'travail',
}
const FAITE = {
  id: 1,
  date: '2026-12-08',
  nom: 'Cluster',
  titre: 'Traction 3×3 cluster',
  type_seance: 'force',
  ressenti: 7,
  note: null,
  series: [{ ...SERIE, id: 1 }],
  renfo: [{ id: 4, exercice_id: 2, series: 2 }],
  records: [],
  poids_du_corps_kg: 77,
  poids_a_jour: false,
  impact: [
    { code: 'dorsaux', nom: 'Grand dorsal', series_equivalentes: 1.65 },
    { code: 'triceps', nom: 'Triceps', series_equivalentes: 0.17 },
  ],
}
const PREVUE = {
  bloc_id: 4,
  bloc_nom: 'Pic',
  rang_modele: 1,
  date: '2026-12-28',
  date_fin: null,
  titre: 'Traction 4×3',
  type_seance: 'force',
  consigne: null,
  exercices: [],
  statut: 'prevue',
}
const EXERCICES = [
  { id: 1, nom: 'Traction lestée', charge_externe: false },
  { id: 2, nom: 'Gainage', charge_externe: false },
]

let seances: object[]
let planning: object[]
let periodes: object[]

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-24T12:00:00') })
  Object.assign(document.documentElement.dataset, { theme: 'large', animations: 'cinema' })
  seances = [FAITE]
  planning = [PREVUE]
  periodes = []
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (requete) => {
    const { url } = requete as Request
    if (url.includes('/planning')) return Response.json(planning)
    if (url.includes('/seances')) return Response.json(seances)
    if (url.includes('/periodes')) return Response.json(periodes)
    if (url.includes('/exercices')) return Response.json(EXERCICES)
    return Response.json([])
  })
})
afterEach(() => {
  delete document.documentElement.dataset.theme
  delete document.documentElement.dataset.animations
})

const ouvrir = (theme = 'large') =>
  rendre(
    <ContexteTheme value={{ id: theme, animation: 'cinema' } as unknown as ContexteThemeValeur}>
      <Calendrier />
    </ContexteTheme>,
  )

describe('Le compte du mois', () => {
  it('compte les faites, les prévues et celles à rattraper, sans les mois voisins', async () => {
    seances = [FAITE, { ...FAITE, id: 2, date: '2026-12-11' }, { ...FAITE, id: 3, date: '2026-11-30' }]
    planning = [
      PREVUE,
      { ...PREVUE, rang_modele: 2, date: '2026-12-20', statut: 'a_rattraper' },
      { ...PREVUE, rang_modele: 3, date: '2026-12-21', statut: 'abandonnee' },
      { ...PREVUE, rang_modele: 4, date: '2027-01-02' },
    ]
    ouvrir()
    expect((await screen.findByText('séances faites')).parentElement).toHaveTextContent(
      /^2 séances faites1 prévue1 à rattraper$/,
    )
  })

  it('le dit quand le mois est vide, avec ou sans filtre', async () => {
    seances = []
    planning = []
    ouvrir()
    expect(await screen.findByText('Aucune séance ce mois-ci')).toBeVisible()
    await userEvent.selectOptions(await screen.findByLabelText('Filtrer par exercice'), 'Gainage')
    expect(screen.getByText('Aucune séance avec cet exercice ce mois-ci')).toBeVisible()
  })
})

describe('Changer de mois', () => {
  it('dit de quel côté le mois arrive, et recommence à chaque fois', async () => {
    ouvrir()
    const mois = () => screen.getByRole('grid').parentElement!
    expect(mois()).not.toHaveAttribute('data-sens')
    await userEvent.click(screen.getByRole('button', { name: 'Mois suivant' }))
    expect(mois()).toHaveAttribute('data-sens', 'suivant')
    expect(mois()).toHaveAttribute('data-tour', 'impair')
    await userEvent.click(screen.getByRole('button', { name: 'Mois suivant' }))
    expect(mois()).toHaveAttribute('data-tour', 'pair')
    await userEvent.click(screen.getByRole('button', { name: 'Aujourd’hui' }))
    expect(mois()).toHaveAttribute('data-sens', 'precedent')
    expect(screen.getByRole('heading', { name: 'décembre 2026' })).toBeInTheDocument()
  })
})

describe('Les rubans des périodes', () => {
  it('une période de deux semaines : un ruban par semaine, aussi long que ses jours', async () => {
    periodes = [{ id: 7, debut: '2026-12-12', fin: '2026-12-20', libelle: 'Pologne', couleur: 'turquoise' }]
    ouvrir()
    const [premier, second] = await screen.findAllByRole('button', { name: 'Pologne' })
    expect(premier!.style.getPropertyValue('--jours')).toBe('2')
    expect(premier).toHaveAttribute('data-commence')
    expect(premier).not.toHaveAttribute('data-finit')
    expect(second!.style.getPropertyValue('--jours')).toBe('7')
    expect(second).toHaveAttribute('data-finit')
  })
})

describe('La fiche d’une séance faite', () => {
  it('montre aussi le renfo et les muscles, du plus au moins', async () => {
    ouvrir()
    await userEvent.click(await screen.findByRole('button', { name: /Traction 3×3 cluster/ }))
    const fiche = within(screen.getByRole('dialog'))
    expect(fiche.getByText('Gainage').parentElement).toHaveTextContent('Gainage2 séries')
    expect(fiche.getByText('Grand dorsal').parentElement).toHaveTextContent('Grand dorsal1,7')
    expect(fiche.getByText('7/10')).toBeInTheDocument()
  })

  it('reste celle de toujours dans les autres thèmes', async () => {
    document.documentElement.dataset.theme = 'papier'
    ouvrir('papier')
    await userEvent.click(await screen.findByRole('button', { name: /Traction 3×3 cluster/ }))
    expect(screen.getByRole('dialog')).not.toHaveTextContent('Grand dorsal')
    expect(screen.getByRole('dialog')).toHaveTextContent('Ressenti 7/10Poids du corps 77 kg')
  })
})

describe('Déplacer une séance', () => {
  const transfert = () => ({ setData: vi.fn(), setDragImage: vi.fn(), effectAllowed: '', dropEffect: '' })
  const saisir = async () => {
    const seance = await screen.findByRole('button', { name: /Traction 4×3/ })
    const depart = createEvent.dragStart(seance, { dataTransfer: transfert() })
    fireEvent(seance, depart)
    return screen.getAllByText('Traction 4×3', { ignore: '[aria-hidden]' }).length
  }

  it('le pavillon suit la main, et reste un seul bouton pour les lecteurs d’écran', async () => {
    ouvrir()
    expect(await saisir()).toBe(2)
    expect(screen.getAllByRole('button', { name: /Traction 4×3/ })).toHaveLength(1)
  })

  it('garde le glisser du navigateur quand les animations sont réduites', async () => {
    document.documentElement.dataset.animations = 'sobre'
    ouvrir()
    expect(await saisir()).toBe(1)
  })
})
