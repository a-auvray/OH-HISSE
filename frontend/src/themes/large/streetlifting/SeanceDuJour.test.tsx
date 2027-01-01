import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { useLocation } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { SeanceDuJour } from '../../../api/types'
import { rendre } from '../../../test/rendu'
import { ContexteTheme, type ContexteThemeValeur } from '../../contexte'
import { SeanceDuJourLarge } from './SeanceDuJour'
import { hisses, seriesDe } from './series'

const proposition = (id: number, exercice: string, series: number, reps: number, lest_kg: number | null) => ({
  exercice_id: id,
  exercice,
  series,
  reps,
  rpe_cible: 7.5,
  lest_kg,
  charge_externe: false,
  justifications: [] as string[],
})

const BLOC = { id: 1, nom: 'Force traction', type: 'force' as const, numero: 3, total: 8, rang_modele: 2 }
const SEANCE = {
  bloc: BLOC,
  nom: 'Dips 2×8 + Traction 2×5',
  type_seance: 'volume',
  poids: { kg: 75, a_jour: true },
  forme: { consignes: ['Récupération incomplète : séance allégée'] },
  consigne: "Descente lente, 3 s d'arrêt",
  propositions: [
    {
      ...proposition(2, 'Dips lestés', 2, 8, 20),
      justifications: ["C'est la charge écrite dans ton programme"],
    },
    { ...proposition(1, 'Traction lestée', 2, 5, 10), methode: 'cluster' },
  ],
  prevue_le: '2026-12-26',
}

function Adresse() {
  const { pathname, state } = useLocation()
  return <output data-testid="adresse">{`${pathname} ${Object.keys((state as object) ?? {}).join()}`}</output>
}

function sousLarge(vue: ReactNode) {
  const theme = { id: 'large', animation: 'immobile' } as ContexteThemeValeur
  rendre(
    <ContexteTheme value={theme}>
      <main>{vue}</main>
      <Adresse />
    </ContexteTheme>,
  )
}

const servir = (seance: object) =>
  vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json(seance))

const ouvrir = async (seance: object = SEANCE) => {
  servir(seance)
  sousLarge(<SeanceDuJourLarge />)
  await screen.findByRole('heading', { level: 2 })
}
const cases = (nom: RegExp) => screen.getAllByRole('button', { name: nom })

describe('Séance du jour, thème Le large', () => {
  beforeEach(() => localStorage.clear())

  it('écrit la séance : nom, type, avancement, charges, efforts et raisons', async () => {
    await ouvrir()

    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Dips 2×8 + Traction 2×5')
    expect(screen.getByText('Volume')).toBeInTheDocument()
    expect(screen.getByText(/^Samedi 26 décembre, /)).toBeInTheDocument()
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuetext', 'Séance 3 sur 8')
    const dips = screen.getByRole('heading', { level: 3, name: 'Dips lestés' }).closest('li')!
    expect(dips).toHaveTextContent('+20 kg')
    expect(dips).toHaveTextContent('effort visé 7,5 sur 10')
    expect(dips).toHaveTextContent('C’est la charge écrite dans ton programme')
    expect(screen.getByRole('heading', { level: 3, name: /Traction lestée/ })).toHaveTextContent('Cluster')
    expect(screen.getByRole('note')).toHaveTextContent('Récupération incomplète')
  })

  it('ouvre la consigne du programme à la demande', async () => {
    await ouvrir()
    expect(screen.queryByText(/Descente lente/)).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Consigne du programme' }))
    expect(screen.getByText('Descente lente, 3 s d’arrêt')).toBeInTheDocument()
  })

  it('hisse une série avec Espace, la poignée ou sa case, et compte les kilos', async () => {
    await ouvrir()
    const bilan = () => screen.getAllByRole('status')[0]
    expect(bilan()).toHaveTextContent('0 série sur 4')

    fireEvent.keyDown(window, { key: ' ' })
    await userEvent.click(screen.getByRole('button', { name: 'Hisser la série suivante' }))
    const dips = cases(/^Dips lestés, série/)
    expect(dips.map((c) => c.getAttribute('aria-pressed'))).toEqual(['true', 'true'])
    // Deux séries de 8 à 75 + 20 kg.
    await waitFor(() =>
      expect(bilan()).toHaveTextContent(/1\s?520.*kg hissés sur 2\s?370, avec ton poids de 75\skg/),
    )

    await userEvent.click(dips[1]!)
    expect(dips[1]).toHaveAttribute('aria-pressed', 'false')
    expect(dips[1]).toHaveTextContent('À hisser')
  })

  it('tire la poignée : la série compte une fois, un petit geste ne compte pas', async () => {
    await ouvrir()
    const poignee = screen.getByRole('button', { name: 'Hisser la série suivante' })
    const tirer = (y: number) => {
      fireEvent.pointerDown(poignee, { button: 0, clientY: 100, pointerId: 1 })
      fireEvent.pointerMove(poignee, { clientY: 100 + y, pointerId: 1 })
      fireEvent.pointerUp(poignee, { pointerId: 1 })
      fireEvent.click(poignee)
    }
    const faites = () => screen.getAllByRole('button', { pressed: true })
    tirer(40)
    expect(screen.queryAllByRole('button', { pressed: true })).toHaveLength(0)
    tirer(130)
    expect(faites()).toHaveLength(1)
  })

  it('laisse Espace aux boutons et aux champs', async () => {
    await ouvrir()
    fireEvent.keyDown(screen.getByRole('button', { name: 'Saisir la séance' }), { key: ' ' })
    expect(screen.queryAllByRole('button', { pressed: true })).toHaveLength(0)
  })

  it('après un clic sur une case, Espace hisse la série suivante sans défaire celle-ci', async () => {
    await ouvrir()
    const dips = cases(/^Dips lestés, série/)
    await userEvent.click(dips[0]!)
    await userEvent.keyboard(' ')
    expect(dips.map((c) => c.getAttribute('aria-pressed'))).toEqual(['true', 'true'])
  })

  it('garde les séries cochées après un rechargement, mais pas pour une autre séance', async () => {
    localStorage.setItem(
      'oh-hisse.seance-hissee.v1',
      JSON.stringify({ seance: '2026-12-26|Dips 2×8 + Traction 2×5', faites: ['0-2-0', 'inconnue'] }),
    )
    await ouvrir()
    expect(screen.getAllByRole('button', { pressed: true })).toHaveLength(1)
  })

  it('ignore les coches d’une autre séance', async () => {
    localStorage.setItem(
      'oh-hisse.seance-hissee.v1',
      JSON.stringify({ seance: '2026-12-20|Autre', faites: ['0-2-0'] }),
    )
    await ouvrir()
    expect(screen.queryAllByRole('button', { pressed: true })).toHaveLength(0)
  })

  it('fête la dernière série et mène à la saisie avec la séance', async () => {
    await ouvrir()
    for (let i = 0; i < 5; i++) act(() => void fireEvent.keyDown(window, { key: ' ' }))

    expect(screen.getByText('Il te reste à la saisir.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Hisser la série suivante' })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Saisir la séance' }))
    expect(screen.getByTestId('adresse')).toHaveTextContent('/streetlifting/saisie seanceDuJour')
  })

  it('dit les blocs réunis, chacun avec son avancement', async () => {
    await ouvrir({
      ...SEANCE,
      reunies: [
        { bloc: BLOC, nom: 'Traction 2×5' },
        { bloc: { ...BLOC, id: 2, nom: 'Spécial dips', numero: 1, total: 2 }, nom: 'Dips 2×8' },
      ],
    })
    expect(screen.getAllByRole('progressbar')).toHaveLength(2)
    expect(screen.getByText(/séance 1 sur 2 de Spécial dips/)).toHaveTextContent('Dips 2×8')
  })

  it('ne devine ni charge ni poids : à choisir, et pesée demandée', async () => {
    await ouvrir({
      ...SEANCE,
      forme: null,
      poids: null,
      propositions: [proposition(1, 'Traction lestée', 3, 5, null), proposition(3, 'Muscle-up', 10, 1, 0)],
    })
    expect(screen.getAllByText('À choisir')).toHaveLength(1)
    expect(screen.getByText('Poids du corps')).toBeInTheDocument()
    expect(screen.getByText(/Sans ton poids/)).toBeInTheDocument()
    expect(screen.queryByText(/kg hissés/)).not.toBeInTheDocument()
    expect(
      within(screen.getByRole('list', { name: 'Muscle-up, 10 séries de 1' })).getAllByRole('button'),
    ).toHaveLength(10)
  })

  it('montre l’échauffement d’un test et l’isolation prévue', async () => {
    await ouvrir({
      ...SEANCE,
      echauffement: [
        { exercice_id: 1, exercice: 'Traction', series: 1, reps: 5, charge_kg: 0, charge_externe: false },
      ],
      renfo: [{ exercice_id: 9, exercice: 'Curl', series: 3 }],
    })
    expect(screen.getByText('Échauffement :').parentElement).toHaveTextContent(
      'Traction 5 reps au poids du corps. Ne compte ni dans ton max ni dans ton volume.',
    )
    expect(screen.getByText(/Curl, 3 séries/)).toBeInTheDocument()
  })

  it('dit la prise, la pause, le repos et les secondes à tenir', async () => {
    await ouvrir({
      ...SEANCE,
      propositions: [
        {
          ...SEANCE.propositions[0]!,
          series: 2,
          reps: 1,
          methode: 'maintien',
          duree_s: 17,
          prise: 'supination',
          repos_s: 240,
        },
      ],
    })
    expect(screen.getByLabelText('Comment le faire')).toHaveTextContent('prise supinationrepos 4 min')
    expect(screen.getByRole('button', { name: /série 1 : 17 s à tenir/ })).toBeInTheDocument()
  })

  it('sans bloc, propose d’en importer un ou de saisir', async () => {
    await ouvrir({ bloc: null, nom: null, poids: null, propositions: [], message: 'Aucun bloc actif.' })
    expect(screen.getByRole('heading', { name: 'Pas de bloc en cours' })).toBeInTheDocument()
    expect(screen.getByText('Aucun bloc actif.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Importer un bloc' })).toHaveAttribute('href', '/objectifs/blocs')
  })

  it('dit l’erreur du serveur', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({ detail: 'Panne' }, { status: 500 }))
    sousLarge(<SeanceDuJourLarge />)
    expect(await screen.findByRole('alert')).toBeInTheDocument()
  })
})

describe('Ce qu’une séance fait hisser', () => {
  const de = (propositions: object[], poids: object | null) =>
    seriesDe({ propositions, poids } as Pick<SeanceDuJour, 'propositions' | 'poids'>)

  it('compte le poids du corps au lest, jamais à la barre, et laisse l’inconnu de côté', () => {
    const series = de(
      [
        proposition(1, 'Traction', 1, 5, 10),
        { ...proposition(2, 'Squat', 1, 5, 100), charge_externe: true },
        proposition(3, 'Dips', 1, 5, null),
      ],
      { kg: 75, a_jour: true },
    )
    expect(series.map((s) => s.kg)).toEqual([425, 500, null])
    expect(hisses(series)).toBe(925)
    // Les pompes ne soulèvent qu'une part du poids du corps, comme dans l'analyse et le briefing.
    const pompes = { ...proposition(4, 'Pompes', 4, 20, 0), part_poids_du_corps: 0.69 }
    expect(hisses(de([pompes], { kg: 75, a_jour: true }))).toBeCloseTo(4140)
    expect(de([proposition(1, 'Traction', 1, 5, 10)], null)[0]?.kg).toBeNull()
  })
})
