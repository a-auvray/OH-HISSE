import { createEvent, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { aujourdhui, isoLocal } from '../../commun/format'
import { rendre } from '../../test/rendu'
import { AvecRattrapage } from './ARattraper'
import { Calendrier } from './Calendrier'
import { nomEtJour, phraseDuJournal } from './changements'

// Un mercredi de milieu de mois : la veille et le lendemain sont toujours à l'écran.
const MAINTENANT = new Date(2026, 11, 16, 12)
const JOUR = isoLocal(MAINTENANT)
const DEMAIN = '2026-12-17'

const PREVUE = {
  bloc_id: 4,
  bloc_nom: 'Pic avant max',
  rang_modele: 1,
  date: JOUR,
  date_fin: null,
  titre: 'Traction 4×3',
  type_seance: 'force',
  consigne: null,
  exercices: [{ exercice_id: 1, series: 4, reps: 3, rpe_cible: 7, charge_kg: 30 }],
  statut: 'prevue',
  journal: [],
}
const MANQUEE = { ...PREVUE, rang_modele: 0, date: '2026-12-10', titre: 'Dips 4×6', statut: 'a_rattraper' }

let planning: object[]
let demandes: { url: string; corps: Record<string, unknown> }[]
let reponses: (() => Response)[]

const applique = () => Response.json({ applique: true, avertissements: [] })
const previent = (...phrases: string[]) => Response.json({ applique: false, avertissements: phrases })

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: MAINTENANT })
  planning = [PREVUE]
  demandes = []
  reponses = []
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (requete) => {
    const r = requete as Request
    if (r.method === 'POST') {
      demandes.push({ url: r.url, corps: (await r.json()) as Record<string, unknown> })
      return (reponses.shift() ?? applique)()
    }
    if (r.url.includes('/a-rattraper'))
      return Response.json(planning.filter((p) => (p as typeof PREVUE).statut === 'a_rattraper'))
    if (r.url.includes('/planning')) return Response.json(planning)
    if (r.url.includes('/seance-du-jour'))
      return Response.json({
        nom: 'Traction 4×3',
        propositions: [],
        prevue_le: DEMAIN,
        a_rattraper: [MANQUEE],
      })
    return Response.json([])
  })
  return () => vi.useRealTimers()
})

/** La case d'un jour, d'après son numéro (les jours hors du mois sont ailleurs dans la grille). */
const caseDu = (iso: string) => {
  const libelle = String(Number(iso.slice(8)))
  const cases = screen.getAllByRole('gridcell').filter((c) => c.firstElementChild?.textContent === libelle)
  return cases.find((c) => !c.hasAttribute('data-hors-mois'))!
}

const transfert = () => ({ setData: vi.fn(), effectAllowed: '', dropEffect: '' })

async function glisser(iso: string) {
  const seance = await screen.findByRole('button', { name: /Traction 4×3/ })
  fireEvent.dragStart(seance, { dataTransfer: transfert() })
  fireEvent.dragOver(caseDu(iso), { dataTransfer: transfert() })
  fireEvent.drop(caseDu(iso), { dataTransfer: transfert() })
}

const urlDe = (rang: number) => `/api/streetlifting/blocs/4/seances/${rang}/changement`

describe('Décaler une séance prévue', () => {
  it('se glisse vers un autre jour, puis s’annule', async () => {
    rendre(<Calendrier />)
    await glisser(DEMAIN)

    expect(await screen.findByText(/est décalée au 17 déc/)).toBeInTheDocument()
    expect(demandes[0]!.url).toContain(urlDe(1))
    expect(demandes[0]!.corps).toMatchObject({ action: 'deplacer', au: DEMAIN, confirme: false })

    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    expect(await screen.findByText(/reprend sa place d’avant/)).toBeInTheDocument()
    expect(demandes[1]!.corps).toMatchObject({ action: 'annuler' })
  })

  it('ne se pose ni dans le passé, ni là où elle est déjà', async () => {
    rendre(<Calendrier />)
    const seance = await screen.findByRole('button', { name: /Traction 4×3/ })
    fireEvent.dragStart(seance, { dataTransfer: transfert() })

    const refus = createEvent.dragOver(caseDu('2026-12-14'), { dataTransfer: transfert() })
    fireEvent(caseDu('2026-12-14'), refus)
    expect(refus.defaultPrevented).toBe(false)
    fireEvent.drop(caseDu('2026-12-14'), { dataTransfer: transfert() })
    fireEvent.drop(caseDu(JOUR), { dataTransfer: transfert() })

    expect(demandes).toEqual([])
  })

  it('prévient d’un conflit, puis laisse faire', async () => {
    reponses = [() => previent('« Dips 4×6 » est déjà prévue ce jour-là'), applique]
    rendre(<Calendrier />)
    await glisser(DEMAIN)

    const panneau = await screen.findByRole('dialog', { name: 'Séance prévue : Traction 4×3' })
    expect(within(panneau).getByRole('alert')).toHaveTextContent('déjà prévue ce jour-là')
    expect(within(panneau).getByLabelText('Décaler au')).toHaveValue(DEMAIN)

    await userEvent.click(within(panneau).getByRole('button', { name: 'Décaler quand même' }))
    await waitFor(() => expect(demandes).toHaveLength(2))
    expect(demandes[1]!.corps).toMatchObject({ au: DEMAIN, confirme: true })
  })

  it('se décale aussi sans glisser, au clavier ou au doigt', async () => {
    rendre(<Calendrier />)
    await userEvent.click(await screen.findByRole('button', { name: /Traction 4×3/ }))
    expect(screen.getByRole('button', { name: 'Décaler' })).toBeDisabled() // même jour

    fireEvent.change(screen.getByLabelText('Décaler au'), { target: { value: '2026-12-20' } })
    await userEvent.click(screen.getByRole('button', { name: 'Décaler' }))

    await waitFor(() => expect(demandes[0]?.corps).toMatchObject({ action: 'deplacer', au: '2026-12-20' }))
  })

  it('changer de date efface l’avertissement de la précédente', async () => {
    reponses = [() => previent('Trop proche')]
    rendre(<Calendrier />)
    await glisser(DEMAIN)
    fireEvent.change(await screen.findByLabelText('Décaler au'), { target: { value: '2026-12-22' } })

    expect(screen.queryByText('Trop proche')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Décaler' })).toBeEnabled()
  })

  it('dit pourquoi un déplacement est refusé', async () => {
    reponses = [() => Response.json({ detail: 'Cette séance est déjà faite.' }, { status: 422 })]
    rendre(<Calendrier />)
    await glisser(DEMAIN)

    expect(await screen.findByRole('alert')).toHaveTextContent('déjà faite')
  })

  it('garde visible une séance manquée, avec de quoi décider', async () => {
    planning = [MANQUEE, PREVUE]
    rendre(<Calendrier />)

    const manquee = await screen.findByRole('button', { name: /^Dips 4×6.*à rattraper/ })
    expect(manquee).toHaveAttribute('data-etat', 'a_rattraper')
    const encart = await screen.findByRole('region', { name: 'Séances à rattraper' })
    await userEvent.click(within(encart).getByRole('button', { name: /Décider pour Dips 4×6/ }))
    expect(within(encart).getByLabelText('Décaler au')).toHaveValue(JOUR)
    await userEvent.click(within(encart).getByRole('button', { name: 'Abandonner la séance' }))

    await waitFor(() => expect(demandes[0]?.url).toContain(urlDe(0)))
    expect(demandes[0]!.corps).toMatchObject({ action: 'abandonner' })
  })

  it('une séance abandonnée reste montrée, et peut revenir', async () => {
    const ligne = { action: 'abandonner', du: JOUR, au: null, fait_le: `${JOUR}T10:00:00Z`, annule: false }
    planning = [{ ...PREVUE, statut: 'abandonnee', journal: [ligne] }]
    rendre(<Calendrier />)

    const seance = await screen.findByRole('button', { name: /Traction 4×3.*abandonnée/ })
    expect(seance).toHaveAttribute('draggable', 'true') // la glisser, c'est la reprendre
    await userEvent.click(seance)
    expect(screen.queryByLabelText('Décaler au')).not.toBeInTheDocument()
    expect(screen.getByLabelText('La reprendre le')).toHaveValue(JOUR)
    expect(screen.getByRole('button', { name: 'Reprendre' })).toBeEnabled()
    await userEvent.click(screen.getByRole('button', { name: 'Annuler le dernier changement' }))

    await waitFor(() => expect(demandes[0]?.corps).toMatchObject({ action: 'annuler' }))
  })
})

describe('Autour de la séance du jour', () => {
  it('dit quand la séance montrée n’est pas pour aujourd’hui, et ce qui reste à rattraper', async () => {
    rendre(
      <AvecRattrapage>
        <p>La vue du thème</p>
      </AvecRattrapage>,
    )

    expect(await screen.findByText(/Rien de prévu aujourd’hui/)).toHaveTextContent('17 décembre')
    expect(screen.getByRole('region', { name: 'Séances à rattraper' })).toHaveTextContent('Dips 4×6')
    expect(screen.getByText('La vue du thème')).toBeInTheDocument()
  })
})

describe('Deux blocs le même jour', () => {
  it('dit que la séance réunit les deux', async () => {
    const reunies = [
      { bloc: { id: 1, nom: 'Force' }, nom: 'Traction 4×3' },
      { bloc: { id: 2, nom: 'Spécial dips' }, nom: 'Dips 4×6' },
    ]
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      Response.json({ bloc: null, nom: null, poids: null, propositions: [], reunies }),
    )
    rendre(
      <AvecRattrapage>
        <p>La vue du thème</p>
      </AvecRattrapage>,
    )

    expect(await screen.findByText(/2 blocs prévoient une séance/)).toHaveTextContent(
      'Traction 4×3 (Force), Dips 4×6 (Spécial dips)',
    )
  })
})

describe('phrases', () => {
  it('raconte chaque changement', () => {
    const commun = { fait_le: '2026-12-16T10:00:00Z' }
    expect(
      phraseDuJournal({ ...commun, action: 'deplacer', du: '2026-12-23', au: '2026-12-24', annule: false }),
    ).toBe('Décalée du 23 déc. au 24 déc.')
    expect(phraseDuJournal({ ...commun, action: 'abandonner', du: null, au: null, annule: true })).toBe(
      'Abandonnée (annulé)',
    )
  })

  it('ajoute le jour à une séance qui n’est pas pour aujourd’hui', () => {
    expect(nomEtJour({ nom: 'Dips' })).toBe('Dips')
    expect(nomEtJour({ nom: 'Dips', prevue_le: '2026-12-24' })).toBe('Dips · 24 déc.')
    expect(nomEtJour(null)).toBeNull()
    expect(aujourdhui()).toBe(JOUR)
  })
})
