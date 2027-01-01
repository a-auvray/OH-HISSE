import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { rendre } from '../../../test/rendu'
import { ContexteTheme, type ContexteThemeValeur } from '../../contexte'
import { ObjectifsLarge } from './Objectifs'

const objectif = (id: number, titre: string, extra: object = {}) => ({
  id,
  titre,
  type: 'max',
  exercice_id: 1,
  exercice: 'Traction lestée',
  charge_externe: false,
  valeur_cible_kg: 45,
  date_cible: '2027-01-02',
  principal: false,
  depart_kg: 40,
  statut: 'en_cours',
  jours_restants: 9,
  blocs: [],
  progression: {
    e1rm_lest_kg: 37.3,
    le: '2026-12-11',
    pourcentage: 12,
    cible_atteinte: false,
    depart_kg: 40,
    depart_a_preciser: false,
  },
  revision: null,
  calcul: null,
  ...extra,
})

const PRINCIPAL = objectif(1, '45 kg aux tractions', {
  principal: true,
  blocs: [{ id: 9, nom: 'Force traction' }],
  revision: { cible_kg: 40, niveau_kg: 39, sens: 'baisse', raison: '2 séances plus dures que prévu' },
  calcul: {
    meilleure: { date: '2026-12-01', max_kg: 43.8 },
    compte_depuis: null,
    niveau_kg: 39,
    niveau_mesures: [],
    niveau_plafond: null,
  },
})
const COUCHE = objectif(2, 'Développé couché à 120 kg', {
  exercice: 'Développé couché',
  charge_externe: true,
  valeur_cible_kg: 120,
  jours_restants: 107,
  progression: null,
  depart_kg: null,
})
const PASSE = objectif(3, 'Mes 35 kg', { statut: 'atteint', jours_restants: -84 })

const BLOC = {
  id: 9,
  nom: 'Force traction',
  type: 'force',
  cycles: 1,
  debut: '2026-12-07',
  fin: null,
  objectifs_ids: [1],
  seances_realisees: 1,
  seances_total: 2,
  actif: true,
  faites: [{ rang_modele: 0, seance_id: 1, date: '2026-12-08' }],
  seances: [
    { nom: 'A', titre: 'Traction 4×3', date: '2026-12-08', type_seance: 'force' },
    { nom: 'B', titre: 'Test 1RM Traction', date: '2126-01-02', type_seance: 'test' },
  ],
}

const theme = { id: 'large', animation: 'immobile' } as unknown as ContexteThemeValeur
const ouvrir = () =>
  rendre(
    <ContexteTheme value={theme}>
      <ObjectifsLarge />
    </ContexteTheme>,
  )

describe('Objectifs, thème Le large', () => {
  let appels: { url: string; methode: string; corps?: unknown }[]
  let liste: ReturnType<typeof objectif>[]

  beforeEach(() => {
    appels = []
    liste = [PRINCIPAL]
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (requete) => {
      const r = requete instanceof Request ? requete : new Request(String(requete))
      const corps: unknown = r.method === 'GET' || r.method === 'DELETE' ? undefined : await r.json()
      appels.push({ url: r.url, methode: r.method, corps })
      if (r.method === 'PATCH' && r.url.endsWith('/statut')) {
        const id = Number(/objectifs\/(\d+)/.exec(r.url)?.[1])
        liste = liste.map((o) => (o.id === id ? { ...o, ...(corps as object) } : o))
      }
      if (r.method !== 'GET') return Response.json({})
      if (r.url.includes('/exercices'))
        return Response.json([{ id: 1, nom: 'Tractions', categorie: 'principal' }])
      if (r.url.includes('/blocs')) return Response.json([BLOC])
      return Response.json(liste)
    })
  })

  it('dit le temps qui reste, ce qui manque, et place chaque chiffre sur la corde', async () => {
    ouvrir()

    const page = within(await screen.findByRole('region', { name: 'Objectif principal' }))
    expect(page.getByRole('heading', { level: 2, name: '45 kg aux tractions' })).toBeInTheDocument()
    expect(page.getByText('J−9')).toBeInTheDocument()
    expect(page.getByText(/Il te manque/)).toHaveTextContent('6 kg')
    const corde = within(page.getByRole('list', { name: 'Repères sur la corde' }))
    expect(corde.getAllByRole('listitem').map((l) => l.textContent)).toEqual([
      '+37,3 kgmax estimé le 11 déc.',
      '+39 kgton niveau aujourd’hui',
      '+40 kgton départ et objectif conseillé',
    ])
    expect(page.getByText('de lest, ton objectif')).toBeInTheDocument()
    expect(page.getByRole('progressbar', { name: '45 kg aux tractions' })).toHaveAttribute(
      'aria-valuenow',
      '12',
    )
  })

  it('n’annonce la cible atteinte que si le serveur le dit', async () => {
    const progression = { ...PRINCIPAL.progression, e1rm_lest_kg: 46, depart_a_preciser: true }
    liste = [
      { ...PRINCIPAL, calcul: null, depart_kg: null, progression } as unknown as typeof PRINCIPAL,
      objectif(2, 'Déjà fait', { progression: { ...PRINCIPAL.progression, cible_atteinte: true } }),
    ]
    ouvrir()

    expect(await screen.findByText('Départ à préciser')).toBeInTheDocument()
    expect(screen.queryByText('Cible atteinte')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Déjà fait/ }))
    expect(screen.getByText('Cible atteinte')).toBeInTheDocument()
  })

  it('garde l’explication de la cible revue, le départ à modifier et l’origine des chiffres', async () => {
    ouvrir()

    // Chaque ligne donne sa valeur fermée, et s'ouvre d'un geste.
    const revue = (await screen.findByText('Cible revue à la baisse')).closest('details')!
    expect(revue).not.toHaveAttribute('open')
    expect(revue.querySelector('summary')).toHaveTextContent('+40 kg')
    fireEvent.click(screen.getByText('Cible revue à la baisse'))
    expect(revue).toHaveAttribute('open')
    expect(
      screen.getByText(/2 séances plus dures que prévu.*Ta cible de \+45 kg est gardée/),
    ).toBeInTheDocument()

    const calcul = screen.getByText('Le calcul').closest('details')!
    expect(calcul.querySelector('summary')).toHaveTextContent('12 % du chemin')
    fireEvent.click(screen.getByText('Le calcul'))
    expect(screen.getByText('+43,8 kg')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'modifier' }))
    fireEvent.change(screen.getByLabelText(/Mon max actuel/), { target: { value: '41' } })
    fireEvent.click(screen.getByRole('button', { name: 'OK' }))
    await waitFor(() =>
      expect(appels).toContainEqual(expect.objectContaining({ methode: 'PATCH', corps: { depart_kg: 41 } })),
    )
  })

  it('montre les séances du programme qui y mène', async () => {
    ouvrir()

    const drisse = within(await screen.findByRole('region', { name: 'Les programmes qui y mènent' }))
    expect(drisse.getByRole('link', { name: 'Force traction' })).toHaveAttribute('href', '/objectifs/blocs')
    expect(await drisse.findByText(/Traction 4×3, faite/)).toBeInTheDocument()
    expect(drisse.getByText(/Test 1RM Traction, prévue/)).toBeInTheDocument()
    expect(drisse.getByText(/1 séance faite sur 2/)).toBeInTheDocument()
    // Peinte si elle est faite, tracée si elle est à venir.
    const plaque = (nom: RegExp) => drisse.getByText(nom).closest('li')!.querySelector('[data-nue]')
    expect(plaque(/Traction 4×3, faite/)).toHaveAttribute('data-faite')
    expect(plaque(/Test 1RM Traction, prévue/)).not.toHaveAttribute('data-faite')
  })

  it('garde à l’écran l’objectif qu’on vient d’atteindre, puis permet de le reprendre', async () => {
    liste = [PRINCIPAL, COUCHE]
    ouvrir()

    fireEvent.click(await screen.findByRole('button', { name: 'Marquer atteint' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Reprendre' }))
    expect(screen.getByRole('heading', { level: 2, name: '45 kg aux tractions' })).toBeInTheDocument()
    await waitFor(() =>
      expect(appels.filter((a) => a.methode === 'PATCH').map((a) => a.corps)).toEqual([
        { statut: 'atteint' },
        { statut: 'en_cours' },
      ]),
    )
  })

  it('passe d’un objectif à l’autre, met en avant et supprime', async () => {
    liste = [PRINCIPAL, COUCHE, PASSE]
    ouvrir()

    const caps = within(await screen.findByRole('navigation', { name: 'Tes objectifs' }))
    fireEvent.click(caps.getByRole('button', { name: /Développé couché/ }))
    expect(screen.getByRole('region', { name: 'Autre objectif' })).toBeInTheDocument()
    expect(screen.getByText('à la barre, ton objectif')).toBeInTheDocument()
    expect(screen.getByText('Pas encore estimé')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Rattacher un bloc' })).toHaveAttribute(
      'href',
      '/objectifs/blocs?objectif=2',
    )
    fireEvent.click(screen.getByRole('button', { name: 'Mettre en avant' }))
    await waitFor(() => expect(appels.some((a) => a.methode === 'PUT')).toBe(true))

    fireEvent.click(caps.getByRole('button', { name: /Mes 35 kg/ }))
    expect(screen.getByRole('button', { name: 'Reprendre' })).toBeInTheDocument()
    // Un premier appui demande, et « Garder » ne touche à rien.
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer' }))
    fireEvent.click(screen.getByRole('button', { name: 'Garder' }))
    expect(appels.some((a) => a.methode === 'DELETE')).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer' }))
    fireEvent.click(screen.getByRole('button', { name: 'Oui, supprimer' }))
    await waitFor(() => expect(appels.some((a) => a.methode === 'DELETE')).toBe(true))
  })

  it('dessine l’objectif à mesure qu’on l’écrit, puis le crée', async () => {
    ouvrir()
    await screen.findByText('J−9')

    fireEvent.click(screen.getByRole('button', { name: '+ Nouvel objectif' }))
    fireEvent.change(await screen.findByLabelText('Intitulé'), { target: { value: 'Dips lourds' } })
    fireEvent.change(screen.getByLabelText(/Cible/), { target: { value: '62,5' } })
    expect(screen.getByText('+62,5 kg')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Date cible'), { target: { value: '2027-06-01' } })
    fireEvent.click(screen.getByRole('button', { name: 'Fixer cet objectif' }))
    await waitFor(() =>
      expect(appels.some((a) => a.methode === 'POST' && a.url.endsWith('/api/objectifs'))).toBe(true),
    )
  })

  it.each([
    [0, 'Jour J'],
    [-3, 'J+3'],
    [1200, 'J−1200'],
  ])('écrit l’échéance à %i jours', async (jours, attendu) => {
    liste = [{ ...PRINCIPAL, jours_restants: jours }]
    ouvrir()
    expect(await screen.findByText(attendu)).toBeInTheDocument()
  })

  it('invite à fixer un cap quand il n’y a rien, et garde les objectifs passés', async () => {
    liste = [PASSE]
    ouvrir()
    expect(await screen.findByRole('heading', { level: 2, name: 'Fixe un cap.' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Mes 35 kg/ })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Créer mon premier objectif' }))
    expect(await screen.findByRole('button', { name: 'Fixer cet objectif' })).toBeInTheDocument()
  })

  it('dit l’erreur quand la lecture échoue', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      Response.json({ detail: 'Base illisible.' }, { status: 500 }),
    )
    ouvrir()
    expect(await screen.findByRole('alert')).toBeInTheDocument()
  })
})
