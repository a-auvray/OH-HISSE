import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { rendre } from '../../test/rendu'
import { Saisie } from './Saisie'

const PROGRAMME = {
  bloc_id: 1,
  bloc: 'Pic avant max',
  rang_modele: 1,
  titre: 'Traction 4×6',
  date: '2026-12-11',
  date_fin: null,
  automatique: true,
}
const SEANCE = {
  id: 9,
  date: '2026-12-12',
  nom: 'Volume',
  ressenti: null,
  note: null,
  bloc_id: null,
  rang_modele: null,
  hors_programme: false,
  programme: PROGRAMME,
  series: [{ id: 1, ordre: 0, exercice_id: 1, reps: 6, lest_kg: 12.5, rpe: 8 }],
  renfo: [],
  poids_du_corps_kg: 77,
  poids_a_jour: true,
  records: [],
}
const bloc = (modif: object) => ({
  id: 1,
  nom: 'Pic avant max',
  debut: '2026-12-07',
  fin: null,
  seances: [
    { nom: 'A', titre: 'Traction 4×3 cluster', date: '2026-12-08', exercices: [] },
    { nom: 'B', titre: 'Traction 4×6', date: '2026-12-11', exercices: [] },
    { nom: 'Sans titre', date: null, exercices: [] },
  ],
  ...modif,
})

describe('Séance du programme', () => {
  let envois: Record<string, unknown>[]
  let seance: object
  let blocs: object[]

  beforeEach(() => {
    envois = []
    seance = SEANCE
    blocs = [bloc({}), bloc({ id: 2, nom: 'Pas encore commencé', debut: '2027-02-01' })]
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (requete) => {
      const r = requete instanceof Request ? requete : new Request(String(requete))
      if (r.method === 'PUT') {
        envois.push((await r.json()) as Record<string, unknown>)
        return Response.json(seance)
      }
      if (r.url.includes('/seances/')) return Response.json(seance)
      if (r.url.includes('/blocs')) return Response.json(blocs)
      if (r.url.includes('/poids')) return Response.json({ kg: 77, a_jour: true })
      return Response.json([
        { id: 1, slug: 'traction', nom: 'Traction lestée', categorie: 'principal', charge_externe: false },
      ])
    })
  })

  const ouvrir = async () => {
    rendre(
      <Routes>
        <Route path="/saisie/:id" element={<Saisie />} />
      </Routes>,
      { adresse: '/saisie/9' },
    )
    return (await screen.findByRole('combobox', { name: 'Séance du programme' })) as HTMLSelectElement
  }
  const valider = async () => {
    await userEvent.click(screen.getByRole('button', { name: 'Valider la séance' }))
    await waitFor(() => expect(envois).toHaveLength(1))
    return envois[0]
  }

  it('dit laquelle est reconnue, et n’écrit rien à la place de l’utilisateur', async () => {
    const choix = await ouvrir()

    expect(choix).toHaveDisplayValue('Reconnue : Traction 4×6, prévue le 11 déc.')
    expect(within(choix).queryByRole('group', { name: 'Pas encore commencé' })).not.toBeInTheDocument()
    const corps = await valider()
    expect(corps).toMatchObject({ bloc_id: null, rang_modele: null })
    expect(corps).not.toHaveProperty('hors_programme')
    expect(await screen.findByText(/Reconnue comme « Traction 4×6, prévue le 11 déc\. »/)).toBeInTheDocument()
  })

  it('se rattache à une autre séance', async () => {
    await userEvent.selectOptions(await ouvrir(), 'Traction 4×3 cluster, prévue le 8 déc.')
    expect(await valider()).toMatchObject({ bloc_id: 1, rang_modele: 0 })
  })

  it('se met hors programme, et y revient', async () => {
    const choix = await ouvrir()
    await userEvent.selectOptions(choix, 'Hors programme')
    expect(choix).toHaveDisplayValue('Hors programme')
    await userEvent.selectOptions(choix, 'auto')
    await userEvent.selectOptions(choix, 'Hors programme')
    expect(await valider()).toMatchObject({ bloc_id: null, hors_programme: true })
  })

  it('garde un ancien rattachement sans séance précise', async () => {
    seance = { ...SEANCE, bloc_id: 2, programme: { ...PROGRAMME, automatique: false } }
    const choix = await ouvrir()
    expect(choix).toHaveDisplayValue('Séance non précisée')
    expect(await valider()).toMatchObject({ bloc_id: 2, rang_modele: null })
    expect(await screen.findByText(/Rattachée à « Traction 4×6/)).toBeInTheDocument()
  })

  it('ne demande rien sans programme à cette date', async () => {
    blocs = [bloc({ fin: '2026-12-10' })]
    rendre(
      <Routes>
        <Route path="/saisie/:id" element={<Saisie />} />
      </Routes>,
      { adresse: '/saisie/9' },
    )
    await screen.findByRole('button', { name: 'Valider la séance' })
    expect(screen.queryByRole('combobox', { name: 'Séance du programme' })).not.toBeInTheDocument()
  })
})
