import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AnimatePresence, usePresence } from 'motion/react'
import { type ReactNode, useState } from 'react'
import { useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { MOI, rendre } from '../../test/rendu'
import { ContexteTheme, type ContexteThemeValeur } from '../contexte'
import { AccueilLarge } from './Accueil'
import { heureLongue } from './lecture'
import { monde } from './monde/monde'

const prop = (exercice: string, plus = {}) => ({
  exercice_id: 1,
  exercice,
  series: 5,
  reps: 5,
  rpe_cible: 8,
  lest_kg: 32.5,
  charge_externe: false,
  justifications: [],
  ...plus,
})
const SEANCE = {
  bloc: { id: 1, nom: 'Force', type: 'force', numero: 3, total: 12, rang_modele: 0 },
  nom: 'A',
  type_seance: 'volume',
  poids: null,
  propositions: [prop('Traction lestée')],
  prevue_le: null,
  a_rattraper: [],
}
const OBJECTIF = {
  id: 1,
  titre: 'Traction à +55 kg',
  type: 'max',
  exercice_id: 4,
  exercice: 'Traction',
  valeur_cible_kg: 55,
  date_cible: '2027-03-01',
  principal: true,
  statut: 'en_cours',
  charge_externe: false,
  jours_restants: 67,
  progression: null,
  calcul: null,
}
const heure = (h: number, danger: string) => ({
  instant: new Date(Date.now() + h * 36e5).toISOString(),
  danger,
  vent_kmh: 10 + h,
  eau_c: 10.5,
  code_meteo: 3,
  nuages_pct: 50,
  hauteur_eau_m: 4,
  vagues_m: 0.4,
})
const MER = () => ({
  maintenant: { vent_kmh: 14.4, eau_c: 10.3, code_meteo: 3, nuages_pct: 50 },
  danger: { niveau: 'rouge', raisons: [{ texte: 'Courant de 2,7 km/h' }] },
  heures: Array.from({ length: 40 }, (_, i) => heure(i, i < 2 ? 'rouge' : 'vert')),
  marees: [
    { type: 'PM', instant: new Date(Date.now() + 9 * 36e5).toISOString(), hauteur_m: 7, coefficient: 91 },
  ],
  soleil: [],
})
const VIE = {
  recuperation: {
    recupere: false,
    restant_h: 6,
    total_h: 24,
    progression: 0.75,
    fin: new Date(Date.now() + 6 * 36e5).toISOString(),
  },
  cheat_meal: { verdict: 'non' },
}

let numero = 100
function Ou() {
  return <p data-testid="ou">{useLocation().pathname}</p>
}

/** Une page qui s'en va reste montée tant que son voyage n'est pas fini : ici, il ne finit pas. */
function EnVoyage({ children }: { children: ReactNode }) {
  usePresence()
  return children
}
function Page() {
  const [la, setLa] = useState(true)
  return (
    <>
      <button type="button" onClick={() => setLa(false)}>
        partir
      </button>
      <AnimatePresence>
        {la && (
          <EnVoyage key="accueil">
            <AccueilLarge />
          </EnVoyage>
        )}
      </AnimatePresence>
    </>
  )
}

/** Chaque test a son utilisateur : l'accueil se souvient du dernier briefing lu par le sien. */
function afficher(reponses: { seance?: unknown; objectifs?: unknown; mer?: unknown; vie?: unknown } = {}) {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (requete) => {
    const url = requete instanceof Request ? requete.url : String(requete)
    const cle = url.includes('seance-du-jour')
      ? 'seance'
      : url.includes('objectifs')
        ? 'objectifs'
        : url.includes('marine')
          ? 'mer'
          : 'vie'
    const defaut = { seance: SEANCE, objectifs: [], mer: undefined, vie: undefined }[cle]
    const r = cle in reponses ? reponses[cle] : defaut
    return r === undefined ? Response.json({ detail: 'Introuvable.' }, { status: 404 }) : Response.json(r)
  })
  return rendre(
    <ContexteTheme value={{ animation: 'immobile', ciel: 'direct' } as ContexteThemeValeur}>
      <Page />
      <Ou />
    </ContexteTheme>,
    { etat: { statut: 'connecte', utilisateur: { ...MOI, id: ++numero } } },
  )
}
const lien = (nom: RegExp) => screen.getByRole('link', { name: nom })

describe('Accueil du Large', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => {
    act(() => monde.regarderHeure(0))
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('mène aux quatre espaces, avant même que les données arrivent', () => {
    afficher()
    expect(lien(/Vie courante/)).toHaveAttribute('href', '/vie-courante')
    expect(lien(/^Streetlifting/)).toHaveAttribute('href', '/streetlifting')
    expect(lien(/Marine/)).toHaveAttribute('href', '/marine')
    expect(lien(/^Objectifs/)).toHaveAttribute('href', '/objectifs')
    expect(screen.getByRole('status')).toHaveTextContent('Chargement')
  })

  it('donne la séance en titre, avec sa charge et son effort, et y mène', async () => {
    afficher()
    const titre = await screen.findByRole('heading', { level: 1 })
    expect(titre).toHaveTextContent('Traction 5×5')
    expect(titre).toHaveTextContent('+32,5 kg')
    expect(titre).toHaveTextContent('effort 8 sur 10')
    expect(titre.closest('a')).toHaveAttribute('href', '/streetlifting/seance-du-jour')
    expect(screen.getByText('Volume')).toBeInTheDocument()
    expect(lien(/^Streetlifting/)).toHaveTextContent('Séance 3 sur 12')
  })

  it('compte les exercices au-delà du quatrième et dit une charge inconnue', async () => {
    const propositions = ['Traction', 'Dips', 'Squat', 'Rowing', 'Curl'].map((e) =>
      prop(e, { lest_kg: null }),
    )
    afficher({ seance: { ...SEANCE, propositions } })
    const titre = await screen.findByRole('heading', { level: 1 })
    expect(titre).toHaveTextContent('Squat')
    expect(titre).not.toHaveTextContent('Rowing')
    expect(titre).toHaveTextContent('+ 2 autres')
    expect(titre).toHaveTextContent('à choisir')
  })

  it('sans bloc, le dit et mène à la saisie', async () => {
    afficher({ seance: { ...SEANCE, bloc: null, propositions: [], message: 'Aucun bloc en cours.' } })
    const titre = await screen.findByRole('heading', { level: 1 })
    expect(titre).toHaveTextContent('Rien de prévu')
    expect(screen.getByText('Aucun bloc en cours.')).toBeInTheDocument()
    expect(titre.closest('a')).toHaveAttribute('href', '/streetlifting/saisie')
    expect(lien(/^Streetlifting/)).toHaveTextContent('Calendrier')
  })

  it('nomme les séances à rattraper', async () => {
    const retard = (titre: string) => ({ bloc_id: 1, rang_modele: 1, titre, date: '2026-12-20' })
    afficher({ seance: { ...SEANCE, a_rattraper: [retard('Traction 4×3 PDC'), retard('Dips 3×6 PDC')] } })
    await screen.findByRole('heading', { level: 1 })
    expect(lien(/^Streetlifting/)).toHaveTextContent('2 à rattraper')
    expect(lien(/^Streetlifting/)).toHaveTextContent(
      'Traction 4×3 et Dips 3×6 au poids du corps, prévues le 20 décembre',
    )
  })

  it('montre le niveau du calcul plutôt que la dernière mesure', async () => {
    const progression = { e1rm_lest_kg: 37, le: '2026-12-01', pourcentage: 67, cible_atteinte: false }
    afficher({ objectifs: [{ ...OBJECTIF, progression, calcul: { niveau_kg: 39 } }] })
    await screen.findByRole('heading', { level: 1 })
    expect(lien(/^Objectifs/)).toHaveTextContent('J−67')
    expect(lien(/^Objectifs/)).toHaveTextContent('Il te manque 16 kg.')
    expect(lien(/^Objectifs/)).toHaveTextContent('Niveau estimé +39 kg pour une cible de +55 kg')
  })

  it('sans niveau connu, n’en invente pas ; sans objectif, propose d’en fixer un', async () => {
    afficher({ objectifs: [OBJECTIF] })
    await screen.findByRole('heading', { level: 1 })
    expect(lien(/^Objectifs/)).not.toHaveTextContent(/manque|Niveau/)
    expect(lien(/^Objectifs/)).toHaveTextContent('+55 kg')
  })

  it('sans objectif, propose d’en fixer un', async () => {
    afficher()
    await screen.findByRole('heading', { level: 1 })
    expect(lien(/^Objectifs/)).toHaveTextContent('Fixe un cap')
  })

  it('donne la mer du moment, sa raison et la prochaine marée', async () => {
    afficher({ mer: MER() })
    await screen.findByRole('heading', { level: 1 })
    expect(lien(/Marine/)).toHaveTextContent('Rouge')
    expect(lien(/Marine/)).toHaveTextContent('Courant de 2,7 km/h. Vent 14 km/h, eau 10,3 °C')
    expect(lien(/Marine/)).toHaveTextContent('coefficient 91')
  })

  it('sans météo, le reste s’affiche et la mer le dit', async () => {
    afficher()
    await screen.findByRole('heading', { level: 1 })
    expect(lien(/Marine/)).toHaveTextContent('Pas de météo')
    expect(lien(/Marine/)).toHaveTextContent('indisponibles')
    expect(lien(/Vie courante/)).toHaveTextContent('—')
  })

  it('fait défiler la journée à la molette : danger, récupération et horloge suivent, puis reviennent', async () => {
    afficher({ mer: MER(), vie: VIE })
    await screen.findByRole('heading', { level: 1 })
    expect(lien(/Vie courante/)).toHaveTextContent('75 %')
    fireEvent.wheel(screen.getByRole('main'), { deltaY: 1200 })

    await waitFor(() => expect(lien(/Marine/)).toHaveTextContent('Vert'))
    expect(lien(/Vie courante/)).toHaveTextContent('Pleine forme')
    expect(screen.getByText('dans 6 h')).toBeInTheDocument()
    expect(screen.getByRole('slider', { name: 'Heure regardée' })).toHaveAttribute(
      'aria-valuetext',
      expect.stringContaining('mer au vert'),
    )

    await userEvent.click(screen.getByRole('button', { name: /^Revenir à maintenant/ }))
    await waitFor(() => expect(lien(/Marine/)).toHaveTextContent('Rouge'))
    expect(screen.queryByText('dans 6 h')).toBeNull()
  })

  it('revient à maintenant avec Échap', async () => {
    afficher({ mer: MER() })
    await screen.findByRole('heading', { level: 1 })
    fireEvent.wheel(screen.getByRole('main'), { deltaY: 600 })
    expect(monde.decalageChoisi).toBeGreaterThan(2)
    fireEvent.keyDown(window.document.body, { key: 'Escape' })
    expect(monde.decalageChoisi).toBe(0)
  })

  it.each([
    ['ArrowUp', '/vie-courante'],
    ['ArrowDown', '/objectifs'],
    ['ArrowLeft', '/streetlifting'],
    ['ArrowRight', '/marine'],
  ])('%s mène à %s', async (key, chemin) => {
    afficher()
    await screen.findByRole('heading', { level: 1 })
    fireEvent.keyDown(document.body, { key })
    expect(screen.getByText(chemin)).toBeInTheDocument()
  })

  it('ignore une flèche tenue, une touche déjà prise et, en partant, tout le clavier', async () => {
    afficher()
    await screen.findByRole('heading', { level: 1 })
    fireEvent.keyDown(document.body, { key: 'ArrowRight', repeat: true })
    const prise = new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })
    prise.preventDefault()
    fireEvent(document.body, prise)
    fireEvent.click(screen.getByRole('button', { name: 'partir' }))
    expect(screen.getByRole('main')).toBeInTheDocument()
    fireEvent.keyDown(document.body, { key: 'ArrowRight' })
    expect(screen.getByTestId('ou')).toHaveTextContent(/^\/$/)
  })

  it('dit le jour de la pleine forme, et garde son heure quand la page reste ouverte', async () => {
    // Un dimanche à 15 h 23 ; la récupération finit le mardi à 7 h 23.
    const dimanche = Date.parse('2026-12-27T15:23:00+01:00')
    vi.useFakeTimers({ now: dimanche, toFake: ['Date', 'setInterval', 'clearInterval'] })
    const fin = '2026-12-29T07:23:00+01:00'
    // L'accueil écrit l'heure de l'appareil : la même qu'ici, quel que soit le fuseau de la machine de test.
    const heure = heureLongue(new Date(fin)).replace(/\s/g, ' ')
    afficher({ vie: { ...VIE, recuperation: { ...VIE.recuperation, restant_h: 40, total_h: 60, fin } } })
    await screen.findByRole('heading', { level: 1 })
    const vie = () => lien(/Vie courante/).textContent?.replace(/\s/g, ' ')
    expect(vie()).toContain(`Pleine forme mardi à ${heure}`)
    expect(vie()).toContain('33 %')

    act(() => void vi.advanceTimersByTime(10 * 36e5))
    expect(vie()).toContain(`Pleine forme demain à ${heure}`)
    await waitFor(() => expect(vie()).toContain('50 %'))
  })

  it('à une heure à venir, donne le danger de l’heure commencée, comme Marine', async () => {
    const pile = Date.parse('2026-12-27T17:00:00+01:00')
    vi.useFakeTimers({ now: pile, toFake: ['Date', 'setInterval', 'clearInterval'] })
    const mer = MER()
    mer.heures.forEach((h, i) => (h.danger = i % 2 ? 'rouge' : 'vert'))
    afficher({ mer })
    await screen.findByRole('heading', { level: 1 })
    // 19 h 45 : 19 h est verte, 20 h est rouge.
    act(() => monde.regarderHeure(2.75))
    expect(lien(/Marine/)).toHaveTextContent('Vert')
    expect(monde.prevision(monde.instant)?.danger).toBe('vert')
    // La météo que le monde relit de lui-même ne remplace pas celle de la page.
    act(() => monde.donnerMeteo({ ...mer } as unknown as Parameters<typeof monde.donnerMeteo>[0]))
    expect(monde.prevision(monde.instant)?.danger).toBe('vert')
    act(() => monde.regarderHeure(3))
    expect(lien(/Marine/)).toHaveTextContent('Rouge')
  })

  it('dit la panne au lieu de « Rien de prévu », et garde le reste', async () => {
    afficher({ seance: undefined, objectifs: undefined, mer: MER() })
    expect(await screen.findByText('Tes séances ne répondent pas')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Recharger' })).toBeInTheDocument()
    expect(screen.queryByText(/Rien de prévu|Fixe un cap/)).not.toBeInTheDocument()
    expect(lien(/^Objectifs/)).toHaveTextContent('Tes objectifs ne répondent pas.')
    expect(lien(/Marine/)).toHaveTextContent('Rouge')
  })

  it('part quand on tire assez, revient sinon', async () => {
    Element.prototype.setPointerCapture ??= () => {}
    afficher()
    await screen.findByRole('heading', { level: 1 })
    const main = screen.getByRole('main')
    const tirer = (dx: number) => {
      fireEvent.pointerDown(main, { button: 0, clientX: 600, clientY: 300 })
      fireEvent.pointerMove(main, { clientX: 600 + dx / 2, clientY: 300 })
      fireEvent.pointerMove(main, { clientX: 600 + dx, clientY: 300 })
    }
    tirer(-40)
    fireEvent.pointerUp(main, { clientX: 560, clientY: 300 })
    expect(screen.getByText('/')).toBeInTheDocument()
    tirer(-400)
    expect(lien(/Marine/)).toHaveAttribute('data-largue')
    fireEvent.pointerUp(main, { clientX: 200, clientY: 300 })
    expect(screen.getByText('/marine')).toBeInTheDocument()
  })

  it('souffle les deux gestes les premières fois, et retient celui dont on s’est servi', async () => {
    afficher({ mer: MER() })
    expect(await screen.findByText(/La molette fait défiler/)).toBeInTheDocument()
    fireEvent.wheel(screen.getByRole('main'), { deltaY: 600 })
    expect(JSON.parse(localStorage.getItem('oh-hisse.large.indices') ?? '{}')).toMatchObject({
      vus: ['molette'],
      visites: 1,
    })
  })
})
