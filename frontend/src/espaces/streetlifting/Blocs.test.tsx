import { fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { rendre } from '../../test/rendu'
import { Blocs } from './Blocs'

const BLOC = {
  nom: 'Force',
  type: 'force',
  cycles: 2,
  objectif: { exercice: 'traction', valeur_cible_kg: 55, date_cible: '2027-02-15' },
  seances: [{ nom: 'A', exercices: [{ exercice: 'traction', series: 3, reps: 5 }] }],
}

const IMPORTE = {
  id: 1,
  nom: 'Force',
  type: 'force',
  cycles: 2,
  seances: [],
  debut: '2026-12-07',
  fin: null,
  objectif_id: 3,
  seances_realisees: 0,
  seances_total: 2,
  actif: true,
  objectif_cree: true,
  objectif_titre: '55 kg de lest aux tractions',
}

describe('Blocs : import', () => {
  let envois: unknown[]
  let reponse: () => Response

  beforeEach(() => {
    envois = []
    reponse = () => Response.json(IMPORTE, { status: 201 })
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (requete) => {
      const r = requete instanceof Request ? requete : new Request(String(requete))
      if (r.method === 'POST') {
        envois.push(await r.json())
        return reponse()
      }
      return Response.json([])
    })
  })

  it('importe le JSON collé dans la zone, avec son objectif, sans fichier', async () => {
    rendre(<Blocs />)
    const zone = screen.getByRole('textbox', { name: /colle le json/i })
    fireEvent.change(zone, { target: { value: '```json\n' + JSON.stringify(BLOC) + '\n```' } })

    await userEvent.click(screen.getByRole('button', { name: 'Importer ce texte' }))

    expect(await screen.findByRole('status')).toHaveTextContent(
      '« Force » importé : 2 séances. Objectif « 55 kg de lest aux tractions » créé et rattaché.',
    )
    expect(envois).toEqual([BLOC])
    expect(zone).toHaveValue('')
  })

  it('importe d’un clic le contenu du presse-papiers', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { readText: async () => JSON.stringify(BLOC) },
    })
    rendre(<Blocs />)

    await userEvent.click(screen.getByRole('button', { name: 'Coller et importer' }))

    expect(await screen.findByRole('status')).toHaveTextContent('« Force » importé')
    expect(envois).toEqual([BLOC])
  })

  it('invite à coller dans la zone quand le navigateur refuse le presse-papiers', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        readText: async () => {
          throw new Error('refusé')
        },
      },
    })
    rendre(<Blocs />)

    await userEvent.click(screen.getByRole('button', { name: 'Coller et importer' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('colle le texte dans la zone')
    expect(envois).toEqual([])
  })

  it('dit où le JSON est cassé, sans rien envoyer', async () => {
    rendre(<Blocs />)
    fireEvent.change(screen.getByRole('textbox', { name: /colle le json/i }), {
      target: { value: '{\n  "nom": "Force",\n  "type" "force"\n}' },
    })

    await userEvent.click(screen.getByRole('button', { name: 'Importer ce texte' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/ligne 3/)
    expect(envois).toEqual([])
  })

  it('affiche l’erreur précise du serveur', async () => {
    reponse = () => Response.json({ detail: 'Exercice inconnu dans le bloc : squat.' }, { status: 422 })
    rendre(<Blocs />)
    fireEvent.change(screen.getByRole('textbox', { name: /colle le json/i }), {
      target: { value: JSON.stringify(BLOC) },
    })

    await userEvent.click(screen.getByRole('button', { name: 'Importer ce texte' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Exercice inconnu dans le bloc : squat.')
  })

  it('dit quand l’objectif existait déjà', async () => {
    reponse = () => Response.json({ ...IMPORTE, objectif_cree: false }, { status: 201 })
    rendre(<Blocs />)
    fireEvent.change(screen.getByRole('textbox', { name: /colle le json/i }), {
      target: { value: JSON.stringify(BLOC) },
    })

    await userEvent.click(screen.getByRole('button', { name: 'Importer ce texte' }))

    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(
        'Rattaché à l’objectif existant « 55 kg de lest aux tractions ».',
      ),
    )
  })

  it('n’active « Importer ce texte » que s’il y a du texte', () => {
    rendre(<Blocs />)

    expect(screen.getByRole('button', { name: 'Importer ce texte' })).toBeDisabled()
  })
})
