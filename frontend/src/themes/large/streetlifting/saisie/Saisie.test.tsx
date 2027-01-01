import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { SaisieLarge } from './Saisie'

const exercice = (id: number, slug: string, nom: string, categorie: string, charge_externe = false) => ({
  id,
  slug,
  nom,
  categorie,
  charge_externe,
  part_poids_du_corps: slug === 'pompes' ? 0.69 : 1,
})
const EXERCICES = [
  exercice(1, 'traction', 'Traction lestée', 'principal'),
  exercice(2, 'dips', 'Dips lestés', 'principal'),
  exercice(6, 'curl', 'Curl', 'renfo', true),
  exercice(12, 'pompes', 'Pompes', 'poids_de_corps'),
]
const serie = (exercice_id: number, module: string, reps: number, lest_kg: number, rpe: number | null) => ({
  exercice_id,
  module,
  reps,
  lest_kg,
  rpe,
  type_serie: 'travail',
  echec: false,
})
const seance = (id: number, date: string, series: object[]) => ({
  id,
  date,
  nom: null,
  ressenti: null,
  note: null,
  bloc_id: null,
  rang_modele: null,
  series,
  renfo: [],
  records: [{ exercice_id: 1, e1rm_lest_kg: 42.5, e1rm_total_kg: 117.5, charge_externe: false }],
  impact: [{ code: 'dos', nom: 'Dos', series_equivalentes: 4.25 }],
})
const FAITES = [
  seance(3, '2026-12-01', [serie(1, 'force', 3, 30, 10), serie(1, 'force', 3, 30, 10)]),
  seance(4, '2026-12-02', [serie(2, 'volume', 12, 15, 7)]),
]
const DU_JOUR = {
  nom: 'Dips 2×8',
  type_seance: 'volume',
  bloc: { id: 5, nom: 'Dips', type: 'volume', numero: 1, total: 4, rang_modele: 0 },
  prevue_le: null,
  propositions: [{ exercice_id: 2, exercice: 'Dips lestés', series: 2, reps: 8, lest_kg: 20, rpe_cible: 7 }],
  renfo: [],
  echauffement: [],
}

type Corps = { series: Record<string, unknown>[]; renfo: unknown[]; nom: string | null }
const envois: { methode: string; corps: Corps }[] = []
let reponse: () => Response
let poids: object | null

function Adresse() {
  return <output data-testid="adresse">{useLocation().pathname}</output>
}

async function ouvrir(adresse: string | { pathname: string; state: unknown } = '/streetlifting/saisie') {
  const rendu = render(
    <MemoryRouter initialEntries={[adresse]}>
      <Routes>
        <Route path="/streetlifting/saisie" element={<SaisieLarge />} />
        <Route path="/streetlifting/saisie/:id" element={<SaisieLarge />} />
        <Route path="*" element={null} />
      </Routes>
      <Adresse />
    </MemoryRouter>,
  )
  await waitFor(() => expect(document.querySelector('form')).toBeInTheDocument())
  return rendu
}
const nombre = (nom: string | RegExp) => screen.getByRole('spinbutton', { name: nom })
const formulaire = () => document.querySelector('form')!

describe('La saisie du Large', () => {
  beforeEach(() => {
    envois.length = 0
    poids = { kg: 75, a_jour: true }
    reponse = () => Response.json(seance(9, '2026-12-27', [serie(1, 'force', 8, 20, 7)]), { status: 201 })
    document.documentElement.dataset.animations = 'immobile'
    localStorage.clear()
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (requete) => {
      const r = requete instanceof Request ? requete : new Request(String(requete))
      if (r.method === 'DELETE') {
        envois.push({ methode: 'DELETE', corps: { series: [], renfo: [], nom: null } })
        return new Response(null, { status: 204 })
      }
      if (r.method !== 'GET') {
        envois.push({ methode: r.method, corps: (await r.json()) as Corps })
        return reponse()
      }
      if (r.url.includes('/exercices')) return Response.json(EXERCICES)
      if (r.url.includes('/blocs')) return Response.json([])
      if (r.url.includes('/seance-du-jour')) return Response.json(DU_JOUR)
      if (r.url.includes('/poids'))
        return poids ? Response.json(poids) : Response.json({ detail: 'Aucune pesée' }, { status: 404 })
      if (/\/seances\/\d+$/.test(r.url)) return Response.json(FAITES[0])
      return Response.json(FAITES)
    })
  })
  afterEach(() => {
    delete document.documentElement.dataset.animations
  })

  it('s’écrit au clavier : 1, puis 20, 4, 8, 7', async () => {
    const u = userEvent.setup()
    await ouvrir()
    expect(formulaire()).toHaveAttribute('data-vide')
    await u.keyboard('1')
    expect(nombre('Lest')).toHaveFocus()
    expect(formulaire()).toHaveAttribute('data-saisie')
    await u.keyboard('20{Enter}4{Enter}8{Enter}7{Enter}')
    expect(screen.getByRole('button', { name: 'Valider la séance' })).toHaveFocus()
    await u.keyboard('{Enter}')
    expect(await screen.findByRole('heading', { name: 'C’est écrit.' })).toHaveFocus()
    expect(envois[0]!.corps.series).toHaveLength(4)
    for (const s of envois[0]!.corps.series)
      expect(s).toMatchObject({ exercice_id: 1, reps: 8, lest_kg: 20, rpe: 7, module: 'force' })
    expect(screen.getByText(/avec le poids du corps/)).toHaveTextContent('Max estimé traction +42,5 kg')
    expect(screen.getByRole('link', { name: 'Corriger' })).toHaveAttribute('href', '/streetlifting/saisie/9')
    expect(formulaire()).not.toHaveAttribute('data-saisie')
  })

  it('ce qui est proposé ne s’enregistre pas sans le dire', async () => {
    const u = userEvent.setup()
    await ouvrir()
    await u.click(screen.getByRole('button', { name: /^Force\./ }))
    expect(nombre('Lest')).toHaveAttribute('aria-valuetext', '30 kg, proposé')
    await u.click(screen.getByRole('button', { name: 'Valider la séance' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Traction : c’est fait ? L’effort restera vide.')
    expect(envois).toHaveLength(0)
    await u.click(screen.getByRole('button', { name: 'Oui, c’est fait' }))
    await waitFor(() => expect(envois).toHaveLength(1))
    expect(envois[0]!.corps.series).toHaveLength(2)
    // L'effort proposé n'a pas été dit : il ne s'invente pas.
    expect(envois[0]!.corps.series[0]).toMatchObject({ reps: 3, lest_kg: 30, rpe: null })
  })

  it('« Non » n’écrit que ce qui est peint', async () => {
    const u = userEvent.setup()
    await ouvrir()
    await u.keyboard('1')
    await u.keyboard('20{Enter}4{Enter}8{Enter}7')
    await u.click(screen.getByRole('button', { name: 'Ajouter : Volume' }))
    await u.keyboard('{Control>}{Enter}{/Control}')
    await u.click(screen.getByRole('button', { name: 'Non, enlève-les' }))
    await waitFor(() => expect(envois).toHaveLength(1))
    expect(envois[0]!.corps.series.every((s) => s.exercice_id === 1)).toBe(true)
  })

  it('va au nombre qui manque', async () => {
    const u = userEvent.setup()
    await ouvrir()
    await u.keyboard('4')
    await u.keyboard('{Enter}')
    await u.click(screen.getByRole('button', { name: 'Valider la séance' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Il manque la charge de traction.')
    expect(nombre('Lest')).toHaveFocus()
  })

  it('les flèches et Échap restent dans le nombre', async () => {
    const u = userEvent.setup()
    await ouvrir()
    await u.keyboard('1')
    await u.keyboard('{ArrowUp}')
    expect(nombre('Lest')).toHaveAttribute('aria-valuetext', '32,5 kg')
    await u.keyboard('4')
    expect(nombre('Lest')).toHaveValue('4')
    await u.keyboard('{Escape}')
    expect(nombre('Lest')).toHaveValue('32,5')
    await u.keyboard('{ArrowRight}')
    expect(nombre('Séries')).toHaveFocus()
    expect(screen.getByTestId('adresse')).toHaveTextContent('/streetlifting/saisie')
  })

  it('une série différente se règle à part', async () => {
    const u = userEvent.setup()
    await ouvrir()
    await u.keyboard('1')
    await u.keyboard('20{Enter}3{Enter}8{Enter}7')
    await u.click(screen.getByRole('button', { name: /^série 2/ }))
    expect(nombre('Répétitions, série 2')).toHaveFocus()
    await u.keyboard('6{Enter}9')
    await u.click(screen.getByRole('button', { name: 'Échec' }))
    await u.keyboard('{Escape}{Control>}{Enter}{/Control}')
    await waitFor(() => expect(envois).toHaveLength(1))
    expect(envois[0]!.corps.series.map((s) => [s.reps, s.rpe, s.echec])).toEqual([
      [8, 7, false],
      [6, 9, true],
      [8, 7, false],
    ])
  })

  it('note la prise de chaque répétition d’un cluster', async () => {
    const u = userEvent.setup()
    await ouvrir()
    await u.keyboard('1')
    await u.keyboard('20{Enter}1{Enter}2{Enter}7')
    await u.click(screen.getByRole('button', { name: 'Méthode' }))
    await u.click(screen.getByRole('option', { name: 'Cluster' }))
    expect(screen.getByText(/Ne compte pas dans ton max/)).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Prise' }))
    await u.click(screen.getByRole('button', { name: /^Répétition 1/ }))
    await u.click(screen.getByRole('button', { name: /^Prise$/ }))
    await u.click(screen.getByRole('button', { name: /^Prise$/ }))
    await u.click(screen.getByRole('button', { name: /^Répétition 2/ }))
    await u.click(screen.getByRole('button', { name: /^Répétition 2/ }))
    fireEvent.submit(formulaire())
    await waitFor(() => expect(envois).toHaveLength(1))
    expect(envois[0]!.corps.series[0]).toMatchObject({
      methode: 'cluster',
      prises: ['pronation', 'supination'],
    })
  })

  it('passe à une isolation, comptée en séries', async () => {
    const u = userEvent.setup()
    await ouvrir()
    await u.keyboard('2')
    await u.click(screen.getByRole('button', { name: 'Exercice : dips' }))
    expect(screen.getByRole('option', { name: 'dips' })).toHaveFocus()
    await u.click(screen.getByRole('option', { name: 'curl' }))
    expect(nombre('Séries')).toHaveFocus()
    await u.keyboard('4{Enter}{Enter}')
    await waitFor(() => expect(envois).toHaveLength(1))
    expect(envois[0]!.corps).toMatchObject({ series: [], renfo: [{ exercice_id: 6, series: 4 }] })
  })

  it('enlève un exercice, et le remet', async () => {
    const u = userEvent.setup()
    await ouvrir()
    await u.keyboard('1')
    await u.keyboard('25')
    await u.click(screen.getByRole('button', { name: 'Enlever' }))
    expect(formulaire()).toHaveAttribute('data-vide')
    await u.click(screen.getByRole('button', { name: 'Remettre' }))
    expect(nombre('Lest')).toHaveAttribute('aria-valuetext', '25 kg')
  })

  it('garde une séance commencée, et l’oublie une fois écrite', async () => {
    const u = userEvent.setup()
    const { unmount } = await ouvrir()
    await u.keyboard('1')
    await u.keyboard('25{Enter}')
    unmount()
    await ouvrir()
    expect(nombre('Lest')).toHaveAttribute('aria-valuetext', '25 kg')
    expect(nombre('Répétitions')).toHaveAttribute('aria-valuetext', '3, proposé')
    await u.keyboard('{Control>}{Enter}{/Control}')
    await u.click(screen.getByRole('button', { name: 'Oui, c’est fait' }))
    await screen.findByRole('heading', { name: 'C’est écrit.' })
    expect(localStorage.length).toBe(0)
  })

  it('reçoit la séance du jour, avec les séries déjà hissées', async () => {
    const { cleDeSeance } = await import('../series')
    localStorage.setItem(
      'oh-hisse.seance-hissee.v1',
      JSON.stringify({ seance: cleDeSeance(DU_JOUR as never), faites: ['0-2-0'] }),
    )
    await ouvrir({ pathname: '/streetlifting/saisie', state: { seanceDuJour: DU_JOUR } })
    expect(screen.getByRole('button', { name: /^série 1/ })).not.toHaveAccessibleName(/proposée/)
    expect(screen.getByRole('button', { name: /^série 2/ })).toHaveAccessibleName(/proposée/)
    expect(screen.getByText(/Prévu/)).toHaveTextContent('+20 kg, 2 fois 8, effort 7')
    expect(screen.getByRole('textbox', { name: 'Nom de la séance' })).toHaveValue('Dips 2×8')
  })

  it('une fois écrite, la séance reçue ne revient pas au rechargement, et le bilan reste', async () => {
    const u = userEvent.setup()
    window.history.replaceState({ usr: { seanceDuJour: DU_JOUR }, key: 'a', idx: 3 }, '')
    await ouvrir({ pathname: '/streetlifting/saisie', state: { seanceDuJour: DU_JOUR } })
    await u.click(screen.getByRole('button', { name: 'Valider la séance' }))
    await u.click(await screen.findByRole('button', { name: 'Oui, c’est fait' }))
    await screen.findByRole('heading', { name: 'C’est écrit.' })
    expect(window.history.state).toEqual({ usr: null, key: 'a', idx: 3 })
    window.history.replaceState(null, '')
  })

  it('corrige et supprime une séance enregistrée', async () => {
    const u = userEvent.setup()
    await ouvrir('/streetlifting/saisie/3')
    expect(nombre('Lest')).toHaveAttribute('aria-valuetext', '30 kg')
    await u.click(nombre('Lest'))
    await u.keyboard('27,5{Control>}{Enter}{/Control}')
    await waitFor(() =>
      expect(envois[0]).toMatchObject({ methode: 'PUT', corps: { series: [{ lest_kg: 27.5 }, {}] } }),
    )
  })

  it('garde une correction commencée, et sait revenir à la séance enregistrée', async () => {
    const u = userEvent.setup()
    const { unmount } = await ouvrir('/streetlifting/saisie/3')
    expect(screen.queryByRole('button', { name: 'Annuler mes changements' })).toBeNull()
    await u.click(nombre('Lest'))
    await u.keyboard('27,5')
    unmount()
    await ouvrir('/streetlifting/saisie/3')
    expect(nombre('Lest')).toHaveAttribute('aria-valuetext', '27,5 kg')
    await u.click(screen.getByRole('button', { name: 'Annuler mes changements' }))
    expect(nombre('Lest')).toHaveAttribute('aria-valuetext', '30 kg')
    expect(localStorage.length).toBe(0)
  })

  it('demande avant de supprimer', async () => {
    const u = userEvent.setup()
    await ouvrir('/streetlifting/saisie/3')
    await u.click(screen.getByRole('button', { name: 'Supprimer la séance' }))
    expect(screen.getByRole('button', { name: 'Garder' })).toHaveFocus()
    expect(envois).toHaveLength(0)
    await u.click(screen.getByRole('button', { name: 'Supprimer' }))
    await waitFor(() => expect(screen.getByTestId('adresse')).toHaveTextContent(/^\/streetlifting$/))
    expect(envois[0]!.methode).toBe('DELETE')
  })

  it('dit pourquoi le serveur refuse, sans rien perdre', async () => {
    const u = userEvent.setup()
    reponse = () => Response.json({ detail: 'La date est dans le futur.' }, { status: 422 })
    await ouvrir()
    await u.keyboard('1')
    await u.keyboard('20{Enter}4{Enter}8{Enter}7{Enter}{Enter}')
    expect(await screen.findByRole('alert')).toHaveTextContent('La date est dans le futur.')
    expect(nombre('Lest')).toHaveAttribute('aria-valuetext', '20 kg')
    expect(formulaire()).toHaveAttribute('data-saisie')
  })

  it('règle la date, le ressenti et la note', async () => {
    const u = userEvent.setup()
    await ouvrir()
    await u.keyboard('1')
    await u.keyboard('20{Enter}1{Enter}8{Enter}7')
    await u.click(screen.getByRole('button', { name: /^Date/ }))
    await u.click(within(screen.getByRole('group', { name: 'Date' })).getByRole('button', { name: 'Hier' }))
    await u.click(
      within(screen.getByRole('group', { name: 'Ressenti sur 10' })).getByRole('button', { name: '8' }),
    )
    await u.click(screen.getByRole('button', { name: /^Note/ }))
    await u.type(screen.getByRole('textbox', { name: 'Note' }), 'Belle journée')
    await u.keyboard('{Escape}')
    await u.click(screen.getByRole('button', { name: 'Valider la séance' }))
    await waitFor(() => expect(envois).toHaveLength(1))
    expect(envois[0]!.corps).toMatchObject({ ressenti: 8, note: 'Belle journée' })
  })

  it('sans pesée, ne compte pas des kilos faux et propose de se peser', async () => {
    poids = null
    const u = userEvent.setup()
    await ouvrir()
    await u.keyboard('1')
    await u.keyboard('20{Enter}1{Enter}8{Enter}7')
    expect(screen.getByText(/sans ton poids/)).toHaveTextContent('160 kg sans ton poids')
    await u.click(screen.getByRole('button', { name: 'Ajouter ton poids' }))
    await u.type(screen.getByRole('textbox', { name: /Ton poids/ }), '77,5{Enter}')
    expect(envois[0]).toMatchObject({ methode: 'POST', corps: { poids_kg: 77.5 } })
  })
})
