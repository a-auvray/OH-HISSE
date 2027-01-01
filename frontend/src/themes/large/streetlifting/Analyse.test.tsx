import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ContexteTheme } from '../../contexte'
import type { ContexteThemeValeur } from '../../contexte'
import { rendre } from '../../../test/rendu'
import { AnalyseLarge } from './Analyse'

const point = (date: string, e1rm: number | null, tonnage: number, plus: object = {}) => ({
  seance_id: 1,
  date,
  e1rm_lest_kg: e1rm,
  e1rm_total_kg: e1rm === null ? null : e1rm + 77,
  poids_du_corps_kg: 77,
  tonnage_kg: tonnage,
  series: 4,
  reps: 12,
  rpe_moyen: 8,
  charge_max_kg: 22,
  charge_externe: false,
  natures: [{ nature: 'force', format: '4×3', charge_max_kg: 22, rpe_moyen: 8 }],
  ...plus,
})
const TRACTION = [
  point('2026-11-04', 35.5, 1900),
  point('2026-11-12', null, 900, {
    charge_max_kg: 30,
    natures: [{ nature: 'cluster', format: '3×3 cluster', charge_max_kg: 30, rpe_moyen: 9 }],
  }),
  point('2026-11-21', 41.5, 2200),
]
const EXERCICES = [
  { id: 1, nom: 'Traction', categorie: 'principal', charge_externe: false },
  { id: 2, nom: 'Dips', categorie: 'principal', charge_externe: false },
  { id: 4, nom: 'Développé couché', categorie: 'principal', charge_externe: true },
]
const OBJECTIF = {
  id: 1,
  titre: '45 kg de lest aux tractions',
  type: 'max',
  exercice_id: 1,
  statut: 'en_cours',
  principal: true,
  valeur_cible_kg: 45,
  date_cible: '2027-01-02',
  jours_restants: 9,
  revision: { cible_kg: 40, niveau_kg: 39, sens: 'baisse', raison: '2 séances plus dures que prévu' },
}

/** Répond comme l'API ; `evolution` : une liste pour tous, ou une par exercice. */
function serveur({
  evolution = TRACTION as unknown[] | Record<string, unknown[]>,
  objectifs = [OBJECTIF] as unknown[],
  max = null as unknown,
  statut = 200,
  exercices = 200,
} = {}) {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (requete) => {
    const url = requete instanceof Request ? requete.url : String(requete)
    const id = url.split('/').at(-1)!
    if (url.includes('/evolution/')) {
      if (statut !== 200) return Response.json({ detail: 'Serveur en panne' }, { status: statut })
      return Response.json(Array.isArray(evolution) ? evolution : (evolution[id] ?? []))
    }
    if (url.includes('/max/')) return Response.json(max)
    if (url.includes('/periodes')) return Response.json([])
    if (url.includes('/objectifs')) return Response.json(objectifs)
    if (exercices !== 200) return Response.json({ detail: 'Exercices illisibles' }, { status: exercices })
    return Response.json(EXERCICES)
  })
}

const theme = { animation: 'immobile' } as unknown as ContexteThemeValeur
const afficher = () =>
  rendre(
    <ContexteTheme value={theme}>
      <AnalyseLarge />
    </ContexteTheme>,
  )
const fil = () => screen.findByRole('slider', { name: 'Séance lue sur la courbe' })

describe('Analyse, thème Le large', () => {
  beforeEach(() => {
    // jsdom ne mesure rien : on donne sa place à la planche.
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(1300)
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(480)
    serveur()
  })

  it('donne le max actuel en grand, le record et la progression', async () => {
    afficher()

    // Le grand chiffre, puis la réponse : la progression, et que c'est le record.
    expect(await fil()).toBeInTheDocument()
    expect(document.querySelector('[data-reponse]')).toHaveTextContent(
      'Oui, +6 kg depuis le 4 nov. C’est ton record.',
    )
    expect(screen.getByRole('heading', { name: 'Traction' })).toBeInTheDocument()
    expect(await fil()).toHaveAttribute('aria-valuetext', expect.stringContaining('+41,5 kg, Max estimé'))
    expect(screen.getByText('4×3 à +22 kg, effort 8 sur 10')).toBeInTheDocument()
    expect(screen.getByText('Max : 118,5 kg en tout, moins tes 77 kg')).toBeInTheDocument()
  })

  it('se lit au clavier, séance par séance, jusqu’à l’objectif, sans quitter la page', async () => {
    afficher()
    const f = await fil()
    await waitFor(() => expect(f).toHaveAttribute('aria-valuemax', '4'))

    // Une séance sans max reste lisible, et le dit.
    expect(fireEvent.keyDown(f, { key: 'ArrowLeft' })).toBe(false)
    expect(f).toHaveAttribute(
      'aria-valuetext',
      expect.stringMatching(/12 novembre, \+30 kg, .*sans max estimé/),
    )
    fireEvent.keyDown(f, { key: 'End' })
    expect(screen.getByText('Ton objectif, dans 9 jours')).toBeInTheDocument()
    expect(screen.getByText('Objectif conseillé : +40 kg')).toBeInTheDocument()
    fireEvent.keyDown(f, { key: 'ArrowRight' })
    expect(f).toHaveAttribute('aria-valuenow', '4')
    // Échap libère le fil, une fois : la touche suivante appartient de nouveau à l'appli.
    expect(fireEvent.keyDown(f, { key: 'Escape' })).toBe(false)
    expect(f).toHaveAttribute('aria-valuenow', '3')
    expect(fireEvent.keyDown(f, { key: 'Escape' })).toBe(true)
  })

  it('suit la souris, et un clic fixe la séance', async () => {
    afficher()
    const f = await fil()
    await waitFor(() => expect(f).toHaveAttribute('aria-valuemax', '4'))
    fireEvent.pointerMove(f, { clientX: 0 })
    expect(f).toHaveAttribute('aria-valuenow', '1')
    fireEvent.pointerLeave(f)
    expect(f).toHaveAttribute('aria-valuenow', '3')
    fireEvent.click(f, { clientX: 0 })
    fireEvent.pointerLeave(f)
    expect(f).toHaveAttribute('aria-valuenow', '1')
  })

  it('met une autre grandeur sur la planche : des charges depuis zéro pour un total', async () => {
    afficher()
    await fil()
    const rail = screen.getByRole('list', { name: 'Grandeurs' })
    expect(within(rail).getAllByRole('button')).toHaveLength(6)

    fireEvent.click(within(rail).getByRole('button', { name: /Tonnage/ }))

    expect(within(rail).getByRole('button', { name: /Tonnage/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Tonnage, en kg')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Semaine' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.queryByRole('radio', { name: 'Séance' })).not.toBeInTheDocument()
    expect(screen.queryByText(/^Objectif/)).not.toBeInTheDocument()
  })

  it('compare un seul type de séance à la fois, au choix', async () => {
    afficher()
    await fil()
    fireEvent.click(screen.getByRole('button', { name: /Charge réelle/ }))

    const types = screen.getByRole('radiogroup', { name: 'Type de séance' })
    fireEvent.click(within(types).getByRole('radio', { name: 'Cluster 1' }))
    expect(screen.getByText(/Une seule séance de ce type/)).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /Charge réelle, de 30 à 30 kg, 1 mesure/ })).toBeInTheDocument()
  })

  it('écrit une charge à la barre sans « + » ni lest', async () => {
    serveur({
      evolution: {
        4: [
          point('2026-11-21', 126.5, 9500, {
            charge_externe: true,
            poids_du_corps_kg: null,
            e1rm_total_kg: 126.5,
          }),
        ],
      },
    })
    afficher()
    fireEvent.click(await screen.findByRole('radio', { name: 'Développé couché' }))

    expect(await fil()).toHaveAttribute('aria-valuetext', expect.stringContaining('126,5 kg'))
    expect(document.querySelector('[data-reponse]')).toHaveTextContent('Un seul max estimé')
    expect(screen.getByText('1RM estimé, en kg à la barre')).toBeInTheDocument()
    expect(screen.getByText('4×3 à 22 kg, effort 8 sur 10')).toBeInTheDocument()
    expect(screen.queryByText(/lest|poids du corps/)).not.toBeInTheDocument()
  })

  it('dit ce qui manque quand il n’y a pas de max, et l’explique sans qu’on le demande', async () => {
    serveur({ evolution: [], objectifs: [] })
    afficher()

    expect(await screen.findByText('Pas encore de max')).toBeInTheDocument()
    expect(screen.getByText(/Le 1RM demande une série courte et dure/)).toBeInTheDocument()
    expect(await screen.findByText(/il faut une série de 10 répétitions au plus/)).toBeInTheDocument()
    expect(screen.queryByRole('slider')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /D’où vient/ })).not.toBeInTheDocument()
  })

  it('montre l’erreur du serveur', async () => {
    serveur({ statut: 500 })
    afficher()
    expect(await screen.findByText('Serveur en panne')).toBeInTheDocument()
  })

  it('sans la liste des exercices, dit la panne et non « pas de données »', async () => {
    serveur({ exercices: 500 })
    afficher()
    expect(await screen.findByText('Exercices illisibles')).toBeInTheDocument()
    expect(screen.queryByText(/Pas encore/i)).not.toBeInTheDocument()
  })

  it('ouvre le calcul du max à côté de la courbe, déjà déplié', async () => {
    serveur({
      max: {
        date: '2026-11-21',
        charge_externe: false,
        poids_du_corps_kg: 77,
        series: [],
        mesure: false,
        max_kg: 41.5,
        bas_kg: 38,
        haut_kg: 45,
        fiabilite: 'bonne',
        courbe: 'generale',
        sous_estime: false,
        seances_mesurees: 2,
        reel_kg: 22,
        reel_reps: 3,
        reel_date: '2026-11-21',
        single_kg: null,
      },
    })
    afficher()
    await fil()
    fireEvent.click(screen.getByRole('button', { name: 'D’où vient ce max ?' }))
    const panneau = screen.getByRole('complementary', { name: 'D’où vient ton max estimé' })
    expect(await within(panneau).findByText(/fiabilité bonne/)).toBeInTheDocument()
    expect(within(panneau).getByRole('group')).toHaveAttribute('open')
    fireEvent.click(screen.getByRole('button', { name: 'Fermer le calcul' }))
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
  })
})
