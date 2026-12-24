import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { PeriodeColoree } from '../../api/types'
import { rendre } from '../../test/rendu'
import { Calendrier } from './Calendrier'

const POLOGNE: PeriodeColoree = {
  id: 7,
  debut: '2026-12-12',
  fin: '2026-12-20',
  libelle: 'Pologne : pas de salle',
  couleur: 'turquoise',
}
const PREVUE = {
  bloc_id: 4,
  bloc_nom: 'Pic',
  rang_modele: 1,
  date: '2026-12-14',
  date_fin: null,
  titre: 'Traction 4×3',
  type_seance: 'force',
  consigne: null,
  exercices: [],
}

let periodes: PeriodeColoree[]
let envois: { methode: string; url: string; corps: unknown }[]

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-24T12:00:00') })
  periodes = []
  envois = []
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (requete) => {
    const r = requete as Request
    if (r.url.includes('/periodes')) {
      if (r.method === 'GET') return Response.json(periodes)
      const corps = r.method === 'DELETE' ? null : await r.json()
      envois.push({ methode: r.method, url: new URL(r.url).pathname, corps })
      return r.method === 'DELETE' ? new Response(null, { status: 204 }) : Response.json({ ...corps, id: 9 })
    }
    return Response.json(r.url.includes('/planning') ? [PREVUE] : [])
  })
})

const jour = (nom: string) => screen.getByRole('button', { name: nom })
const panneau = () => screen.findByRole('dialog')

async function colorier() {
  rendre(<Calendrier />)
  await screen.findByRole('button', { name: /Traction 4×3/ })
  await userEvent.click(screen.getByRole('button', { name: 'Colorier une période' }))
}

describe('Colorier une période', () => {
  it('glisse la souris du premier au dernier jour, puis enregistre', async () => {
    await colorier()
    fireEvent.pointerDown(jour('samedi 12 décembre'), { pointerType: 'mouse', button: 0 })
    fireEvent.pointerEnter(jour('mercredi 16 décembre'), { pointerType: 'mouse' })
    expect(jour('lundi 14 décembre')).toHaveAttribute('aria-pressed', 'true')
    expect(jour('jeudi 17 décembre')).toHaveAttribute('aria-pressed', 'false')
    fireEvent.pointerUp(jour('dimanche 20 décembre'), { pointerType: 'mouse' })

    const p = within(await panneau())
    expect(p.getByText('12 déc. au 20 déc. · 9 jours')).toBeInTheDocument()
    await userEvent.type(p.getByLabelText('Ce qui se passe'), 'Pologne')
    await userEvent.click(p.getByRole('radio', { name: 'Rose' }))
    await userEvent.click(p.getByRole('button', { name: 'Enregistrer' }))

    await waitFor(() =>
      expect(envois).toEqual([
        {
          methode: 'POST',
          url: '/api/streetlifting/periodes',
          corps: { debut: '2026-12-12', fin: '2026-12-20', libelle: 'Pologne', couleur: 'rose' },
        },
      ]),
    )
  })

  it('au doigt ou au clavier : le premier jour, puis le dernier, dans n’importe quel ordre', async () => {
    await colorier()
    fireEvent.click(jour('dimanche 20 décembre'))
    expect(screen.getByRole('status', { name: '' }).textContent).toContain('dernier jour')
    fireEvent.click(jour('samedi 12 décembre'))
    expect(within(await panneau()).getByLabelText('Premier jour')).toHaveValue('2026-12-12')
    expect(within(await panneau()).getByLabelText('Dernier jour')).toHaveValue('2026-12-20')
  })

  it('garde le premier jour quand on change de mois', async () => {
    await colorier()
    await userEvent.click(jour('lundi 28 décembre'))
    await userEvent.click(screen.getByRole('button', { name: 'Mois suivant' }))
    await userEvent.click(jour('mardi 5 janvier'))
    expect(within(await panneau()).getByLabelText('Premier jour')).toHaveValue('2026-12-28')
    expect(within(await panneau()).getByLabelText('Dernier jour')).toHaveValue('2027-01-05')
  })

  it('un seul jour se prend en le choisissant deux fois', async () => {
    await colorier()
    await userEvent.click(jour('mardi 15 décembre'))
    await userEvent.click(jour('mardi 15 décembre'))
    expect(within(await panneau()).getByText('15 déc.')).toBeInTheDocument()
  })

  it('Échap abandonne, et une séance ne s’ouvre pas pendant le choix', async () => {
    await colorier()
    await userEvent.click(jour('lundi 14 décembre'))
    expect(screen.queryByRole('dialog')).toBeNull()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('button', { name: 'lundi 14 décembre' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Colorier une période' })).toBeInTheDocument()
  })
})

describe('Une période posée', () => {
  beforeEach(() => {
    periodes = [POLOGNE]
  })

  it('colore ses cases, se nomme chaque semaine, et laisse la séance en place', async () => {
    rendre(<Calendrier />)
    await screen.findAllByRole('button', { name: 'Pologne : pas de salle' })
    const cases = document.querySelectorAll('[role=gridcell][data-periode=turquoise]')
    expect(cases).toHaveLength(9)
    // Le samedi 12, puis le lundi 14.
    expect(screen.getAllByRole('button', { name: 'Pologne : pas de salle' })).toHaveLength(2)
    const seance = screen.getByRole('button', { name: /Traction 4×3/ })
    expect(seance.closest('[role=gridcell]')).toHaveAttribute('data-periode', 'turquoise')
    expect(seance).toHaveAttribute('draggable', 'true')
  })

  it('se modifie depuis la liste', async () => {
    rendre(<Calendrier />)
    await userEvent.click(await screen.findByRole('button', { name: /9 jours/ }))
    const p = within(await panneau())
    fireEvent.change(p.getByLabelText('Dernier jour'), { target: { value: '2026-12-11' } })
    expect(p.getByRole('button', { name: 'Enregistrer' })).toBeDisabled()
    fireEvent.change(p.getByLabelText('Dernier jour'), { target: { value: '2026-12-22' } })
    await userEvent.click(p.getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(envois[0]).toMatchObject({ methode: 'PUT', corps: { fin: '2026-12-22' } }))
  })

  it('ne se supprime qu’après une confirmation', async () => {
    rendre(<Calendrier />)
    await userEvent.click(await screen.findByRole('button', { name: /9 jours/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Supprimer' }))
    expect(envois).toEqual([])
    await userEvent.click(screen.getByRole('button', { name: 'Oui, supprimer la période' }))
    await waitFor(() =>
      expect(envois[0]).toMatchObject({ methode: 'DELETE', url: '/api/streetlifting/periodes/7' }),
    )
  })
})
