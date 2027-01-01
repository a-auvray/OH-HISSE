import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { rendre } from '../../test/rendu'
import { Calendrier } from './Calendrier'
import { memeSeance, peutAller } from './changements'

const JOUR = '2026-12-16'
const FAITE = {
  id: 7,
  date: '2026-12-14',
  nom: null,
  titre: 'Dips 5×5',
  type_seance: 'volume',
  ressenti: null,
  note: null,
  series: [],
  renfo: [],
  records: [],
}
const JUMELLE = { ...FAITE, id: 8, titre: 'Pompes 3×30' }
const PREVUE = {
  bloc_id: 4,
  bloc_nom: 'Pic',
  rang_modele: 1,
  date: '2026-12-18',
  date_fin: null,
  titre: 'Traction 4×3',
  type_seance: 'force',
  consigne: 'Descente lente',
  exercices: [{ exercice_id: 1, series: 4, reps: 3, rpe_cible: 7, charge_kg: 32.5, methode: 'pause' }],
  renfo: [{ exercice_id: 3, exercice: 'Gainage', series: 2 }],
  statut: 'prevue',
  journal: [],
}
const EXERCICES = [
  { id: 1, nom: 'Traction lestée', categorie: 'principal', charge_externe: false },
  { id: 2, nom: 'Dips lestés', categorie: 'principal', charge_externe: false },
  { id: 3, nom: 'Gainage', categorie: 'renfo', charge_externe: false },
]

let seances: { id: number; date: string }[]
let planning: object[]
let supprimees: object[]
let envoyes: { methode: string; url: string; corps: Record<string, unknown> }[]
let refus: Response | null

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 16, 12) })
  seances = [FAITE, JUMELLE]
  planning = [PREVUE]
  supprimees = []
  envoyes = []
  refus = null
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (requete) => {
    const r = requete as Request
    const { pathname, searchParams } = new URL(r.url)
    if (r.method !== 'GET') {
      envoyes.push({ methode: r.method, url: pathname, corps: await r.json() })
      if (refus) return refus
      return Response.json(r.method === 'PATCH' ? FAITE : { applique: true, avertissements: [] })
    }
    if (pathname.endsWith('/supprimees')) return Response.json(supprimees)
    if (pathname.endsWith('/planning')) return Response.json(planning)
    if (pathname.endsWith('/exercices')) return Response.json(EXERCICES)
    if (pathname.endsWith('/seances'))
      return Response.json(
        seances.filter((s) => s.date >= searchParams.get('debut')! && s.date <= searchParams.get('fin')!),
      )
    return Response.json([])
  })
})
afterEach(() => vi.useRealTimers())

function Adresse() {
  return <output data-testid="adresse">{useLocation().pathname}</output>
}
const ouvrir = () =>
  rendre(
    <>
      <Calendrier />
      <Adresse />
    </>,
  )
const seance = (nom: RegExp) => screen.findByRole('button', { name: nom })
/** La souris s'attarde : les gestes paraissent. */
const gestes = async (nom: RegExp) => {
  await userEvent.hover(await seance(nom))
  return within(await screen.findByRole('group', { name: /^Pour / }))
}
const caseDu = (n: string) =>
  screen
    .getAllByRole('gridcell')
    .find((c) => c.firstElementChild?.textContent === n && !c.hasAttribute('data-hors-mois'))!

describe('Où une séance peut aller', () => {
  it('faite, jamais dans le futur ; à faire, jamais dans le passé ; et jamais là où elle est', () => {
    const [faite, prevue] = [FAITE as never, PREVUE as never]
    expect(['2026-12-13', '2026-12-14', JOUR, '2026-12-17'].map((d) => peutAller(faite, d, JOUR))).toEqual([
      true,
      false,
      true,
      false,
    ])
    expect(['2026-12-15', JOUR, '2026-12-18'].map((d) => peutAller(prevue, d, JOUR))).toEqual([
      false,
      true,
      false,
    ])
    expect(memeSeance(faite, prevue)).toBe(false)
  })
})

describe('Une séance faite, depuis le mois', () => {
  it('« Modifier » mène à sa saisie', async () => {
    ouvrir()
    await userEvent.click((await gestes(/Dips 5×5/)).getByRole('button', { name: 'Modifier' }))
    expect(screen.getByTestId('adresse')).toHaveTextContent('/streetlifting/saisie/7')
  })

  it('se supprime après une question qui la nomme, puis s’annule, même dans un autre mois', async () => {
    ouvrir()
    await userEvent.click((await gestes(/Dips 5×5/)).getByRole('button', { name: 'Supprimer' }))
    const question = screen.getByRole('alertdialog', {
      name: 'Supprimer « Dips 5×5 » du lundi 14 décembre ?',
    })
    expect(envoyes).toEqual([])

    seances = [JUMELLE]
    await userEvent.click(within(question).getByRole('button', { name: 'Supprimer' }))
    expect(await screen.findByText('« Dips 5×5 » du 14 déc. est supprimée')).toBeInTheDocument()
    expect(envoyes).toEqual([
      { methode: 'PATCH', url: '/api/streetlifting/seances/7', corps: { supprimee: true } },
    ])
    await waitFor(() => expect(screen.queryByRole('button', { name: /Dips 5×5/ })).not.toBeInTheDocument())
    expect(await seance(/Pompes 3×30/)).toBeInTheDocument() // sa voisine du même jour reste

    await userEvent.click(screen.getByRole('button', { name: 'Mois suivant' }))
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    expect(await screen.findByText('« Dips 5×5 » est revenue au 14 déc.')).toBeInTheDocument()
    expect(envoyes[1]).toMatchObject({ url: '/api/streetlifting/seances/7', corps: { supprimee: false } })
  })

  it('Suppr pose la question, Échap y renonce et rend le focus', async () => {
    ouvrir()
    const s = await seance(/Dips 5×5/)
    s.focus()
    await userEvent.keyboard('{Delete}')
    const question = screen.getByRole('alertdialog')
    expect(within(question).getByRole('button', { name: 'Supprimer' })).toHaveFocus()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    await waitFor(() => expect(s).toHaveFocus())
    expect(envoyes).toEqual([])
  })

  it('change de jour d’un clic sur le mois, dans le passé seulement, et revient', async () => {
    ouvrir()
    await userEvent.click((await gestes(/Dips 5×5/)).getByRole('button', { name: 'Déplacer' }))
    expect(screen.getByText(/À quel jour mettre « Dips 5×5 »/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'jeudi 17 décembre' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'lundi 14 décembre' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'jeudi 10 décembre' }))
    expect(await screen.findByText('« Dips 5×5 » passe au 10 déc.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(envoyes).toHaveLength(2))
    expect(envoyes.map((e) => e.corps)).toEqual([{ date: '2026-12-10' }, { date: '2026-12-14' }])
  })

  it('se glisse vers un jour passé, pas vers demain', async () => {
    ouvrir()
    const s = await seance(/Dips 5×5/)
    const dataTransfer = { setData: vi.fn(), effectAllowed: '', dropEffect: '' }
    fireEvent.dragStart(s, { dataTransfer })
    fireEvent.drop(caseDu('17'), { dataTransfer })
    expect(envoyes).toEqual([])
    fireEvent.drop(caseDu('15'), { dataTransfer })
    await waitFor(() => expect(envoyes[0]?.corps).toEqual({ date: '2026-12-15' }))
  })

  it('refusée par une appli pas relancée, elle reste là et le dit', async () => {
    refus = Response.json({ detail: 'Method Not Allowed' }, { status: 405 })
    ouvrir()
    await userEvent.click((await gestes(/Dips 5×5/)).getByRole('button', { name: 'Supprimer' }))
    const question = screen.getByRole('alertdialog')
    await userEvent.click(within(question).getByRole('button', { name: 'Supprimer' }))
    expect(await within(question).findByRole('alert')).toHaveTextContent('doit être relancée')
    expect(await seance(/Dips 5×5/)).toBeInTheDocument()
  })

  it('se supprime aussi depuis sa fiche', async () => {
    ouvrir()
    await userEvent.click(await seance(/Dips 5×5/))
    const fiche = screen.getByRole('dialog')
    await userEvent.click(within(fiche).getByRole('button', { name: 'Supprimer' }))
    const question = within(fiche).getByRole('alertdialog')
    await userEvent.click(within(question).getByRole('button', { name: 'Garder' }))
    expect(within(fiche).queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(within(fiche).getByRole('button', { name: 'Déplacer' })).toBeInTheDocument()
  })
})

describe('Une séance prévue, depuis le mois', () => {
  it('se retire, et revient', async () => {
    ouvrir()
    await userEvent.click((await gestes(/Traction 4×3/)).getByRole('button', { name: 'Supprimer' }))
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Supprimer' }))
    expect(await screen.findByText('« Traction 4×3 » du 18 déc. est supprimée')).toBeInTheDocument()
    expect(envoyes[0]).toMatchObject({
      url: '/api/streetlifting/blocs/4/seances/1/changement',
      corps: { action: 'retirer' },
    })
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    expect(await screen.findByText('« Traction 4×3 » est revenue au 18 déc.')).toBeInTheDocument()
    expect(envoyes[1]!.corps).toMatchObject({ action: 'annuler' })
  })

  it('change d’exercices pour ce jour-là, sans perdre l’effort visé ni la méthode', async () => {
    ouvrir()
    await userEvent.click((await gestes(/Traction 4×3/)).getByRole('button', { name: 'Modifier' }))
    const form = await screen.findByRole('form', { name: 'Modifier Traction 4×3' })
    expect(within(form).getByRole('button', { name: 'Enregistrer' })).toBeDisabled()
    const charge = within(form).getByLabelText('Charge en kilos')
    expect(charge).toHaveValue('32,5')
    await userEvent.clear(charge)
    await userEvent.type(charge, '27,5')
    await userEvent.click(within(form).getByRole('button', { name: 'Ajouter un exercice' }))
    await userEvent.selectOptions(within(form).getAllByLabelText('Exercice')[1]!, 'Dips lestés')
    await userEvent.click(within(form).getByRole('button', { name: 'Enlever Gainage' }))
    await userEvent.click(within(form).getByRole('button', { name: 'Enregistrer' }))

    expect(await screen.findByText('« Traction 4×3 » du 18 déc. est modifiée')).toBeInTheDocument()
    expect(envoyes[0]!.corps).toMatchObject({
      action: 'modifier',
      contenu: {
        exercices: [
          { exercice_id: 1, series: 4, reps: 3, charge_kg: 27.5, rpe_cible: 7, methode: 'pause' },
          { exercice_id: 2, series: 3, reps: 5, charge_kg: null, rpe_cible: null, methode: null },
        ],
        renfo: [],
      },
    })
  })

  it('n’envoie rien d’impossible, et dit quoi corriger', async () => {
    ouvrir()
    await userEvent.click((await gestes(/Traction 4×3/)).getByRole('button', { name: 'Modifier' }))
    const form = await screen.findByRole('form')
    await userEvent.clear(within(form).getByLabelText('Répétitions'))
    await userEvent.click(within(form).getByRole('button', { name: 'Enregistrer' }))
    expect(within(form).getByRole('alert')).toHaveTextContent('Traction lestée : de 1 à 100 répétitions.')
    await userEvent.click(within(form).getByRole('button', { name: 'Enlever Traction lestée' }))
    await userEvent.click(within(form).getByRole('button', { name: 'Enlever Gainage' }))
    await userEvent.click(within(form).getByRole('button', { name: 'Enregistrer' }))
    expect(within(form).getByRole('alert')).toHaveTextContent('Garde au moins un exercice')
    expect(envoyes).toEqual([])
  })
})

describe('Les séances supprimées', () => {
  it('restent au pied du mois, d’où elles reviennent', async () => {
    supprimees = [
      { titre: 'Dips 5×5', date: '2026-10-02', type_seance: 'volume', supprimee_le: '', seance_id: 3 },
      {
        titre: 'Traction 4×3',
        date: '2026-12-19',
        type_seance: 'force',
        supprimee_le: '',
        bloc_id: 4,
        rang_modele: 2,
      },
    ]
    ouvrir()
    await userEvent.click(await screen.findByText('2 séances supprimées'))
    await userEvent.click(screen.getByRole('button', { name: /Remettre Dips 5×5/ }))
    expect(await screen.findByText('« Dips 5×5 » est revenue au 2 oct.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Remettre Traction 4×3/ }))
    await waitFor(() => expect(envoyes).toHaveLength(2))
    expect(envoyes[0]).toMatchObject({ url: '/api/streetlifting/seances/3', corps: { supprimee: false } })
    expect(envoyes[1]).toMatchObject({
      url: '/api/streetlifting/blocs/4/seances/2/changement',
      corps: { action: 'annuler' },
    })
  })
})
