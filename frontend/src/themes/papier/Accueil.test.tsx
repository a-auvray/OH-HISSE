import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { reponsesBriefing } from '../../test/briefingCharge'
import { rendre } from '../../test/rendu'
import { AccueilPapier } from './Accueil'

describe('Accueil du thème Papier', () => {
  beforeEach(() => {
    localStorage.clear()
    // Sans données, les blocs affichent leurs états d'attente : la page reste complète.
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      Response.json({ detail: 'Introuvable.' }, { status: 404 }),
    )
  })

  it('est marqué comme accueil, pour s’empiler sur un écran étroit', () => {
    // `global.css` ne lève la largeur minimale de 1100 px que pour une page marquée `data-accueil`.
    rendre(<AccueilPapier />)
    expect(screen.getByRole('main')).toHaveAttribute('data-accueil')
  })

  it('ouvre les quatre espaces par leurs rabats', () => {
    rendre(<AccueilPapier />)

    const rabats = {
      'Vie courante': '/vie-courante',
      Streetlifting: '/streetlifting',
      Marine: '/marine',
      Objectifs: '/objectifs',
    }
    for (const [nom, chemin] of Object.entries(rabats)) {
      // jsdom applique aussi les règles « écran étroit », où les rabats cèdent la place aux liens « Entrer dans… ».
      const lien = screen.getByLabelText(`${nom} : ouvrir l’espace`)
      expect(lien).toHaveAttribute('href', chemin)
    }
  })

  it('salue, et garde une jauge de progression par bloc qui en a une', () => {
    rendre(<AccueilPapier />)

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Pas de séance prévue')
    expect(screen.getByText(/Bonjour, Antoine|Bonsoir, Antoine/)).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: 'Récupération' })).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: 'Avancement du bloc' })).toBeInTheDocument()
  })

  it('écrit la charge à la barre sans « + » ni lest quand l’objectif et l’exercice sont à charge externe', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(reponsesBriefing(true))
    rendre(<AccueilPapier />)

    expect(await screen.findByText(/Développé couché à 140 kg · 120 \/ 140 kg/)).toBeInTheDocument()
    expect(screen.getByText('5×5 @ 140 kg')).toBeInTheDocument()
    expect(screen.queryByText(/\+120|lest/)).not.toBeInTheDocument()
  })

  it('garde le signe et le lest pour un exercice au lest', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(reponsesBriefing(false))
    rendre(<AccueilPapier />)

    expect(await screen.findByText(/Traction à \+55 kg · \+42 \/ 55 kg/)).toBeInTheDocument()
    expect(screen.getByText('5×5 @ +32,5 kg')).toBeInTheDocument()
  })

  it('passe du jour au soir et s’en souvient', async () => {
    rendre(<AccueilPapier />)
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: '◐ Mode sombre' }))

    expect(screen.getByRole('main')).toHaveAttribute('data-ton', 'soir')
    expect(screen.getByRole('button', { name: '◑ Mode clair' })).toHaveAttribute('aria-pressed', 'true')
    expect(localStorage.getItem('oh-hisse.ton')).toBe('soir')
  })

  it('reprend le ton mémorisé', () => {
    localStorage.setItem('oh-hisse.papier.ton', 'soir')

    rendre(<AccueilPapier />)

    expect(screen.getByRole('main')).toHaveAttribute('data-ton', 'soir')
  })

  it('ne propose « Se déconnecter » qu’hors démo', () => {
    rendre(<AccueilPapier />)

    expect(screen.getByRole('button', { name: 'Se déconnecter' })).toBeInTheDocument()
  })
})
