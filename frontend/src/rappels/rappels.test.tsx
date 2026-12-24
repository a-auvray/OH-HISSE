import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ECRITURE } from '../api/client'
import type { ProgrammeWindows, RappelEnCours, ReglagesRappels } from '../api/types'
import { rendre } from '../test/rendu'
import { PageRappels } from './PageRappels'
import { Rappel } from './Rappel'
import { heure } from './textes'

const json = (corps: unknown, status = 200) =>
  new Response(status === 204 ? null : JSON.stringify(corps), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })

/** Les requêtes reçues (« POST /chemin »), et une réponse par adresse. */
function simulerApi(reponses: Record<string, (corps: unknown) => Response>) {
  const recues: { appel: string; corps: unknown }[] = []
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (entree) => {
    const requete = entree as Request
    const appel = `${requete.method} ${new URL(requete.url).pathname}`
    const texte = await requete.clone().text()
    const corps: unknown = texte ? JSON.parse(texte) : null
    recues.push({ appel, corps })
    return (reponses[appel] ?? (() => json({ detail: 'inattendu' }, 500)))(corps)
  })
  return recues
}

const RIEN: RappelEnCours = { sections: [], reports: [], prochain: '2026-12-25T07:00:00Z' }
const A_NOTER: RappelEnCours = {
  sections: [
    {
      genre: 'saisie',
      titre: 'Poids et sommeil à noter',
      lignes: ['Rien n’est encore noté pour aujourd’hui.'],
      alerte: null,
      chemin: '/vie-courante',
    },
  ],
  reports: [
    { choix: '30min', moment: '2026-12-24T09:30:00Z' },
    { choix: '1h', moment: '2026-12-24T10:00:00Z' },
  ],
  prochain: '2026-12-25T07:00:00Z',
}
const SEANCE: RappelEnCours = {
  ...A_NOTER,
  sections: [
    {
      genre: 'seance',
      titre: 'Séance du jour : Traction 3×5',
      lignes: ['Traction lestée : 3 × 5 à +22,5 kg'],
      alerte: 'Dos pas encore remis',
      chemin: '/streetlifting/seance-du-jour',
    },
    ...A_NOTER.sections,
  ],
}

afterEach(() => vi.useRealTimers())

describe('barre de rappel', () => {
  it('ne montre rien quand il n’y a rien à rappeler', async () => {
    const recues = simulerApi({ 'GET /api/rappels': () => json(RIEN) })
    rendre(<Rappel />)

    await waitFor(() => expect(recues).toHaveLength(1))
    expect(screen.queryByLabelText('Rappel')).toBeNull()
    expect(recues.map((r) => r.appel)).toEqual(['GET /api/rappels'])
  })

  it('réunit la séance et la saisie dans une seule barre, et prévient Windows qu’elle est vue', async () => {
    const recues = simulerApi({
      'GET /api/rappels': () => json(SEANCE),
      'POST /api/rappels/montre': () => json(null, 204),
    })
    rendre(<Rappel />)

    expect(await screen.findByRole('link', { name: /Séance du jour/ })).toHaveAttribute(
      'href',
      '/streetlifting/seance-du-jour',
    )
    expect(screen.getAllByLabelText('Rappel')).toHaveLength(1)
    expect(screen.getByText('Traction lestée : 3 × 5 à +22,5 kg')).toBeInTheDocument()
    expect(screen.getByText('Dos pas encore remis')).toBeInTheDocument()
    await waitFor(() => expect(recues.map((r) => r.appel)).toContain('POST /api/rappels/montre'))
  })

  it('ne montre d’abord que le titre d’une longue séance, et le reste à la demande', async () => {
    const [seance, saisie] = SEANCE.sections
    const longue = {
      ...seance!,
      lignes: ['Dips lestés : 4 × 5 à +40 kg', 'Traction lestée : 3 × 5 à +10 kg'],
    }
    simulerApi({
      'GET /api/rappels': () => json({ ...SEANCE, sections: [longue, saisie] }),
      'POST /api/rappels/montre': () => json(null, 204),
    })
    rendre(<Rappel />)

    const bouton = await screen.findByRole('button', { name: 'Détail' })
    expect(screen.getByText('Dos pas encore remis')).toBeInTheDocument()
    expect(screen.queryByText(/Dips lestés/)).toBeNull()

    await userEvent.click(bouton)

    expect(screen.getByText('Dips lestés : 4 × 5 à +40 kg')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Réduire' })).toHaveAttribute('aria-expanded', 'true')
  })

  it('se tait sur la page où il mène', async () => {
    const recues = simulerApi({
      'GET /api/rappels': () => json(SEANCE),
      'POST /api/rappels/montre': () => json(null, 204),
    })
    rendre(<Rappel />, { adresse: '/streetlifting/seance-du-jour' })

    expect(await screen.findByText('Poids et sommeil à noter')).toBeInTheDocument()
    expect(screen.queryByText(/Séance du jour/)).toBeNull()
    await waitFor(() => expect(recues.map((r) => r.appel)).toContain('POST /api/rappels/montre'))
  })

  it('reporte, dit quand ça revient, et ne propose que les reports possibles', async () => {
    let etat = A_NOTER
    const recues = simulerApi({
      'GET /api/rappels': () => json(etat),
      'POST /api/rappels/montre': () => json(null, 204),
      'POST /api/rappels/reporter': () => {
        etat = RIEN
        return json({ revient_le: '2026-12-24T09:30:00Z' })
      },
    })
    rendre(<Rappel />)

    await userEvent.click(await screen.findByRole('button', { name: 'Dans 30 min' }))

    expect(await screen.findByRole('status')).toHaveTextContent(/^Le rappel revient (demain )?à 10 h 30\.$/)
    expect(screen.queryByRole('button', { name: 'Ce soir' })).toBeNull()
    expect(recues.find((r) => r.appel === 'POST /api/rappels/reporter')?.corps).toEqual({ choix: '30min' })
  })

  it('disparaît d’elle-même après un enregistrement', async () => {
    let etat = A_NOTER
    simulerApi({
      'GET /api/rappels': () => json(etat),
      'POST /api/rappels/montre': () => json(null, 204),
    })
    rendre(<Rappel />)
    await screen.findByLabelText('Rappel')

    etat = RIEN
    act(() => void window.dispatchEvent(new Event(ECRITURE)))

    await waitFor(() => expect(screen.queryByLabelText('Rappel')).toBeNull())
  })

  it('se montre à l’heure annoncée, même annoncée des heures avant', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-24T06:00:00Z') })
    let etat: RappelEnCours = { ...RIEN, prochain: '2026-12-24T07:05:00Z' }
    simulerApi({
      'GET /api/rappels': () => json(etat),
      'POST /api/rappels/montre': () => json(null, 204),
    })
    rendre(<Rappel />)
    await act(() => vi.advanceTimersByTimeAsync(64 * 60_000))
    expect(screen.queryByLabelText('Rappel')).toBeNull()

    etat = A_NOTER
    await act(() => vi.advanceTimersByTimeAsync(62_000)) // 7 h 05 et une seconde

    expect(screen.getByLabelText('Rappel')).toBeInTheDocument()
  })

  it('dit que rien n’est reporté quand le serveur refuse', async () => {
    simulerApi({
      'GET /api/rappels': () => json(A_NOTER),
      'POST /api/rappels/montre': () => json(null, 204),
      'POST /api/rappels/reporter': () => json({ detail: 'panne' }, 500),
    })
    rendre(<Rappel />)

    await userEvent.click(await screen.findByRole('button', { name: 'Dans 1 h' }))

    expect(await screen.findByRole('status')).toHaveTextContent('rien n’est reporté')
  })

  it('« C’est vu » l’écarte pour la journée', async () => {
    let etat = A_NOTER
    simulerApi({
      'GET /api/rappels': () => json(etat),
      'POST /api/rappels/montre': () => json(null, 204),
      'POST /api/rappels/vu': () => {
        etat = RIEN
        return json(null, 204)
      },
    })
    rendre(<Rappel />)

    await userEvent.click(await screen.findByRole('button', { name: /C’est vu/ }))

    await waitFor(() => expect(screen.queryByLabelText('Rappel')).toBeNull())
  })
})

describe('heure', () => {
  const midi = new Date('2026-12-24T11:00:00Z')

  it.each([
    ['2026-12-24T18:00:00Z', 'à 19 h'],
    ['2026-12-24T09:30:00Z', 'à 10 h 30'],
    ['2026-12-25T07:00:00Z', 'demain à 8 h'],
  ])('%s se lit « %s »', (instant, texte) => {
    expect(heure(instant, midi)).toBe(texte)
  })
})

const REGLAGES: ReglagesRappels = {
  debut: '08:00:00',
  fin: '21:00:00',
  saisie: true,
  saisie_heure: '08:00:00',
  seance: true,
  seance_heure: '08:00:00',
  bilan: true,
  bilan_jour: 6,
  bilan_heure: '19:00:00',
  fenetre: false,
}
const INACTIF: ProgrammeWindows = {
  disponible: true,
  active: false,
  en_marche: false,
  a_jour: false,
  notifications_bloquees: false,
  probleme: null,
  raccourci: 'C:/Demarrage/Oh Hisse - rappels.lnk',
}

function ouvrirLaPage(
  programme: Partial<ProgrammeWindows> = {},
  plus: Parameters<typeof simulerApi>[0] = {},
) {
  let reglages = REGLAGES
  const recues = simulerApi({
    'GET /api/rappels/reglages': () => json(reglages),
    'PUT /api/rappels/reglages': (corps) => {
      reglages = corps as ReglagesRappels
      return json(reglages)
    },
    'GET /api/rappels/programme': () => json({ ...INACTIF, ...programme }),
    'GET /api/rappels/apercu': () => json(SEANCE.sections),
    ...plus,
  })
  rendre(<PageRappels />)
  return recues
}
const ligne = (titre: string) => screen.getByText(titre).closest('div')

describe('page Rappels', () => {
  it('enregistre ce qui a changé et garde le reste', async () => {
    const recues = ouvrirLaPage()

    await userEvent.click(await screen.findByLabelText('Séance prévue'))
    await userEvent.selectOptions(screen.getByLabelText('Jour du bilan'), 'lundi')
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))

    expect(await screen.findByText('C’est enregistré.')).toBeInTheDocument()
    expect(recues.find((r) => r.appel === 'PUT /api/rappels/reglages')?.corps).toEqual({
      ...REGLAGES,
      debut: '08:00',
      fin: '21:00',
      saisie_heure: '08:00',
      seance: false,
      seance_heure: '08:00',
      bilan_jour: 0,
      bilan_heure: '19:00',
    })
    expect(screen.getByLabelText('Heure du rappel de séance')).toBeDisabled()
  })

  it('affiche le refus du serveur', async () => {
    ouvrirLaPage(
      {},
      { 'PUT /api/rappels/reglages': () => json({ detail: 'L’heure est hors de la plage.' }, 422) },
    )
    await userEvent.click(await screen.findByRole('button', { name: 'Enregistrer' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('hors de la plage')
  })

  it('programme non activé : rien quand l’appli est fermée', async () => {
    ouvrirLaPage()

    await screen.findByText('Appli fermée')
    expect(ligne('Appli ouverte')).toHaveAttribute('data-marche', 'oui')
    expect(ligne('Appli fermée')).toHaveAttribute('data-marche', 'non')
    expect(ligne('Ordinateur éteint ou en veille')).toHaveAttribute('data-marche', 'non')
    expect(screen.getByRole('button', { name: 'Activer' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Désactiver' })).toBeNull()
  })

  it('notifications coupées dans Windows : elle ne promet rien, sauf avec la petite fenêtre', async () => {
    ouvrirLaPage({ active: true, en_marche: true, a_jour: true, notifications_bloquees: true })

    expect(await screen.findByText(/Rallume-les/)).toBeInTheDocument()
    expect(ligne('Appli fermée')).toHaveAttribute('data-marche', 'non')

    await userEvent.click(screen.getByLabelText(/petite fenêtre/))
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))

    await waitFor(() => expect(screen.queryByText(/Rallume-les/)).toBeNull())
    expect(ligne('Appli fermée')).toHaveAttribute('data-marche', 'oui')
  })

  it('active le programme sur demande seulement', async () => {
    let active = false
    const etat = () => json({ ...INACTIF, active, en_marche: active, a_jour: active })
    const recues = ouvrirLaPage(
      {},
      {
        'GET /api/rappels/programme': etat,
        'PUT /api/rappels/programme': () => {
          active = true
          return etat()
        },
      },
    )

    const bouton = await screen.findByRole('button', { name: 'Activer' })
    expect(recues.some((r) => r.appel.startsWith('PUT'))).toBe(false)
    await userEvent.click(bouton)

    expect(await screen.findByRole('button', { name: 'Désactiver' })).toBeInTheDocument()
    expect(recues.find((r) => r.appel === 'PUT /api/rappels/programme')?.corps).toEqual({ action: 'activer' })
    expect(ligne('Appli fermée')).toHaveAttribute('data-marche', 'oui')
  })

  it('en ligne, elle dit franchement que seule l’appli ouverte rappelle', async () => {
    ouvrirLaPage({ disponible: false, raccourci: null })

    expect(await screen.findByText(/n’est pas installée sur ton ordinateur/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Activer' })).toBeNull()
    expect(screen.queryByLabelText(/petite fenêtre/)).toBeNull()
  })
})
