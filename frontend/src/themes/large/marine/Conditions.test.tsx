import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { Conditions } from '../../../api/types'
import { rendre } from '../../../test/rendu'
import { ContexteTheme, type ContexteThemeValeur } from '../../contexte'
import { monde } from '../monde/monde'
import { ConditionsLarge } from './Conditions'

const JOUR = 864e5
const debut = Date.parse('2026-11-23T13:00:00+01:00')
const iso = (heures: number) => new Date(debut + heures * 36e5).toISOString()

/** Vert de 13 h à 17 h, rouge ensuite, noir à 19 h, vert de nouveau le lendemain de 9 h à 11 h. */
const danger = (rang: number) =>
  rang === 6 ? 'noir' : rang < 4 || rang === 20 || rang === 21 ? 'vert' : 'rouge'
const HEURES = Array.from({ length: 48 }, (_, i) => ({
  instant: iso(i),
  danger: danger(i),
  hauteur_eau_m: 4,
  distance_eau_m: 100 + i * 10,
  vent_kmh: 12 + i,
  rafales_kmh: 22 + i,
  vent_direction_deg: 225,
  air_c: 6,
  eau_c: 11.8,
  vagues_m: 0.5,
  courant_kmh: 1,
  courant_direction_deg: 90,
  code_meteo: 3,
  nuages_pct: 80,
  pluie_pct: 10,
}))

const CONDITIONS = {
  spot: { id: 1, nom: 'Ouistreham' },
  maintenant: {
    instant: new Date(debut + 5 * 6e4).toISOString(),
    eau_c: 11.8,
    air_c: 6,
    ressenti_c: 3,
    vent_kmh: 12,
    rafales_kmh: 20,
    vent_direction_deg: 225,
    vagues_m: 0.3,
    vagues_direction_deg: 300,
    periode_s: 4,
    houle_m: 0.3,
    courant_kmh: 2.6,
    courant_direction_deg: 110,
    code_meteo: 3,
    nuages_pct: 95,
    hauteur_eau_m: 4.6,
    tendance: 'montante',
    distance_eau_m: 50,
  },
  heures: HEURES,
  marees: [
    { type: 'PM', instant: '2026-11-23T14:52:00+01:00', hauteur_m: 6.9, coefficient: 87 },
    { type: 'BM', instant: '2026-11-23T21:30:00+01:00', hauteur_m: 0.9, coefficient: null },
  ],
  soleil: [0, 1].map((j) => ({
    jour: `2026-11-2${3 + j}`,
    lever: new Date(Date.parse('2026-11-23T08:23:00+01:00') + j * JOUR).toISOString(),
    coucher: new Date(Date.parse('2026-11-23T17:11:00+01:00') + j * JOUR).toISOString(),
  })),
  danger: { niveau: 'vert', raisons: [] },
  perimees: false,
  source: 'Open-Meteo · marées estimées',
} as unknown as Conditions

const afficher = (conditions = CONDITIONS) =>
  rendre(
    <ContexteTheme value={{ animation: 'immobile' } as ContexteThemeValeur}>
      <ConditionsLarge conditions={conditions} spotId={1} />
    </ContexteTheme>,
  )
const curseur = () => screen.getByRole('slider', { name: 'Voyage dans le temps' })
/** Les espaces insécables se lisent comme des espaces. */
const texte = (el: HTMLElement) => (el.textContent ?? '').replace(/\s/g, ' ')

describe('Conditions de la mer, thème Le large', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: debut + 5 * 6e4, toFake: ['Date', 'setInterval', 'clearInterval'] })
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({ creneaux: [] }))
  })
  afterEach(() => {
    act(() => monde.regarderHeure(0))
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('dit d’abord si l’on peut y aller, et jusqu’à quand', () => {
    afficher()

    expect(texte(screen.getByRole('status'))).toBe('Danger Vert')
    expect(texte(screen.getByRole('heading', { level: 2 }))).toBe('Vas-y avant 17 h.')
    expect(screen.getByText('Conditions favorables')).toBeInTheDocument()
    expect(screen.getByText(/Vert jusqu’à 17.h, encore 3.h.55/)).toBeInTheDocument()
  })

  it('montre le temps conseillé dans l’eau quand l’assistant le connaît', async () => {
    vi.mocked(fetch).mockImplementation(async () =>
      Response.json({
        creneaux: [{ debut: iso(1), fin: iso(1.5) }],
        recommandations: { durees: { conseille_min: 15, maximum_min: 25, texte: '' } },
      }),
    )
    afficher()

    await waitFor(() => expect(screen.getByText(/15.min/)).toBeInTheDocument())
    expect(texte(screen.getByRole('heading', { level: 2 }))).toBe('Vas-y entre 14 h et 14 h 30.')
    expect(screen.getByRole('link', { name: 'Préparer ma sortie' })).toHaveAttribute(
      'href',
      '/marine/assistant',
    )
  })

  it('donne les raisons du danger, toutes', () => {
    afficher({
      ...CONDITIONS,
      danger: {
        niveau: 'noir',
        raisons: [
          { niveau: 'noir', texte: 'Orage' },
          { niveau: 'rouge', texte: 'Nuit tombée' },
        ],
      },
    } as Conditions)

    expect(screen.getByRole('status')).toHaveTextContent('Noir')
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Mer interdite.')
    expect(screen.getByText('Ne pas y aller')).toBeInTheDocument()
    expect(screen.getByText(/Orage\. Nuit tombée\./)).toBeInTheDocument()
  })

  it('montre tous les instruments : un chiffre et une ligne, le complément au toucher', () => {
    afficher()

    const instruments = within(screen.getByRole('region', { name: 'Instruments' }))
    for (const nom of ['Hauteur d’eau', 'Vent de SO', 'Eau', 'Vagues', 'Courant', 'Couvert'])
      expect(instruments.getByRole('heading', { level: 3, name: nom })).toBeInTheDocument()
    expect(instruments.getByText('La mer monte')).toBeVisible()
    expect(instruments.getByText(/Nuit à 17.h.11/)).toBeVisible()
    // La consigne d'eau froide ne se replie pas.
    expect(instruments.getByText('Sous 15° : entre lentement')).toBeVisible()

    const deplier = [
      ['Hauteur d’eau', /≈ 50 m de sable/],
      ['Eau', /ressenti 3°/],
      ['Vent de SO', /^Force \d/],
      ['Couvert', /% de nuages/],
    ] as const
    for (const [nom, complement] of deplier) {
      const bouton = instruments.getByRole('button', { name: nom })
      expect(bouton).toHaveAttribute('aria-expanded', 'false')
      expect(instruments.getByText(complement)).not.toBeVisible()
      fireEvent.click(bouton)
      expect(bouton).toHaveAttribute('aria-expanded', 'true')
      expect(instruments.getByText(complement)).toBeVisible()
    }
  })

  it('avance dans la journée au clavier : le danger, les chiffres et le monde suivent', () => {
    afficher()

    fireEvent.keyDown(document.body, { key: 'ArrowRight' })
    expect(curseur()).toHaveAttribute(
      'aria-valuetext',
      expect.stringMatching(/aujourd’hui à 14.h, danger vert/),
    )
    fireEvent.keyDown(curseur(), { key: 'PageUp' })
    expect(texte(screen.getByRole('heading', { level: 2 }))).toBe('Aujourd’hui à 20 h')
    expect(screen.getByRole('status')).toHaveTextContent('Rouge')
    expect(screen.getByText('Il fait nuit à cette heure-là.')).toBeInTheDocument()
    expect(screen.getByText(/≈ 170 m de sable/)).toBeInTheDocument()
    expect(monde.decalageChoisi).toBeCloseTo(6.92, 1)

    fireEvent.keyDown(curseur(), { key: 'ArrowLeft' })
    expect(screen.getByRole('status')).toHaveTextContent('Noir')

    fireEvent.click(screen.getByRole('button', { name: 'Maintenant' }))
    expect(monde.decalageChoisi).toBe(0)
    expect(screen.queryByRole('button', { name: 'Maintenant' })).not.toBeInTheDocument()
  })

  it('ne fait pas défiler l’heure avec une flèche tenue depuis l’accueil', () => {
    afficher()
    const tenir = () => fireEvent.keyDown(document.body, { key: 'ArrowRight', repeat: true })
    tenir()
    tenir()
    expect(monde.decalageChoisi).toBe(0)

    fireEvent.keyDown(document.body, { key: 'ArrowRight' })
    tenir()
    expect(monde.decalageChoisi).toBeCloseTo(1.92, 1)
  })

  it('laisse la flèche gauche ramener à l’accueil quand on est au présent', () => {
    afficher()
    const coque = vi.fn((e: KeyboardEvent) => e.defaultPrevented)
    window.addEventListener('keydown', coque)

    fireEvent.keyDown(document.body, { key: 'ArrowRight' })
    fireEvent.keyDown(document.body, { key: 'ArrowLeft' })
    fireEvent.keyDown(document.body, { key: 'ArrowLeft' })
    window.removeEventListener('keydown', coque)

    expect(coque.mock.results.map((r) => r.value)).toEqual([true, true, false])
  })

  it('ouvre les 48 heures, les marées et les sources, et emmène à une heure choisie', async () => {
    afficher()
    fireEvent.click(screen.getByRole('button', { name: 'Voir les 48 heures' }))

    const panneau = within(screen.getByRole('dialog', { name: 'Les 48 heures' }))
    expect(panneau.getAllByRole('row', { name: /^Rafales/ })).toHaveLength(2)
    expect(panneau.getByText(/coefficient 87/)).toBeInTheDocument()
    expect(panneau.getByText(/Sources : Open-Meteo, marées estimées/)).toBeInTheDocument()

    fireEvent.click(panneau.getByRole('button', { name: /19.h, danger noir/ }))
    expect(screen.getByRole('status')).toHaveTextContent('Noir')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('tient debout quand il manque presque tout', () => {
    afficher({
      ...CONDITIONS,
      maintenant: { instant: CONDITIONS.maintenant.instant },
      heures: [],
      marees: [],
      soleil: [],
      perimees: true,
    } as unknown as Conditions)

    expect(screen.getAllByText('—').length).toBeGreaterThan(3)
    expect(screen.getByText('Air inconnu')).toBeInTheDocument()
    expect(screen.getByText(/Open-Meteo ne répond pas/)).toBeInTheDocument()
  })
})
