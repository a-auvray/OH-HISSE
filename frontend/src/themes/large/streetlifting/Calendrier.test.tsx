import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { rendre } from '../../../test/rendu'
import { ContexteTheme, type ContexteThemeValeur } from '../../contexte'
import { CalendrierLarge } from './Calendrier'
import { noter, oublier } from './calendrier/fraiche'

const SERIE = {
  exercice_id: 1,
  ordre: 0,
  reps: 3,
  lest_kg: 30,
  rpe: null,
  echec: false,
  prise: null,
  type_serie: 'travail',
}
const FAITE = {
  id: 1,
  date: '2026-12-08',
  nom: 'Cluster',
  titre: 'Traction 3×3 cluster',
  type_seance: 'force',
  ressenti: 7,
  note: 'Bonne forme',
  series: [
    { ...SERIE, id: 1, rpe: 9 },
    { ...SERIE, id: 2 },
    { ...SERIE, id: 3, reps: 2, echec: true },
  ],
  renfo: [{ id: 4, exercice_id: 2, series: 2 }],
  records: [{ exercice_id: 1, e1rm_lest_kg: 37.3, charge_externe: false }],
  poids_du_corps_kg: 77,
  poids_a_jour: false,
  programme: { automatique: true, titre: 'Traction 4×3', date: '2026-12-08', bloc: 'Pic' },
  impact: [
    { code: 'dorsaux', nom: 'Grand dorsal', series_equivalentes: 1.65 },
    { code: 'triceps', nom: 'Triceps', series_equivalentes: 0.17 },
  ],
}
const PREVUE = {
  bloc_id: 4,
  bloc_nom: 'Pic',
  rang_modele: 1,
  date: '2026-12-28',
  date_fin: null,
  titre: 'Traction 4×3',
  type_seance: 'force',
  consigne: 'Descente lente',
  exercices: [
    { exercice_id: 1, series: 4, reps: 3, rpe_cible: 7, charge_kg: 25, charge_ecrite_kg: 30, methode: null },
  ],
  statut: 'prevue',
}
const EN_RETARD = { ...PREVUE, rang_modele: 2, date: '2026-12-20', titre: 'Dips 4×8', statut: 'a_rattraper' }
const EXERCICES = [
  { id: 1, nom: 'Traction lestée', charge_externe: false },
  { id: 2, nom: 'Gainage', charge_externe: false },
]
const POLOGNE = { id: 7, debut: '2026-12-12', fin: '2026-12-20', libelle: 'Pologne', couleur: 'turquoise' }

let seances: { date: string }[]
let planning: { date: string }[]
let periodes: object[]
let retards: object[]
let supprimees: object[]
/** Ce que l'appli répond à un changement, et ce qu'on lui a envoyé. */
let reponse: object
let envoyes: { url: string; methode: string; corps: Record<string, unknown> }[]

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-24T12:00:00') })
  localStorage.clear()
  oublier()
  seances = [FAITE]
  planning = [PREVUE, EN_RETARD]
  periodes = [POLOGNE]
  retards = [EN_RETARD]
  supprimees = []
  reponse = { applique: true }
  envoyes = []
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (requete) => {
    const { url, method } = requete as Request
    if (method !== 'GET') {
      envoyes.push({ url, methode: method, corps: await (requete as Request).json() })
      return Response.json(reponse)
    }
    const { searchParams } = new URL(url)
    const duMois = (x: { date: string }) =>
      x.date >= (searchParams.get('debut') ?? '') && x.date <= (searchParams.get('fin') ?? '9')
    if (url.includes('/supprimees')) return Response.json(supprimees)
    if (url.includes('/planning')) return Response.json(planning.filter(duMois))
    if (url.includes('/seances')) return Response.json(seances.filter(duMois))
    if (url.includes('/periodes')) return Response.json(periodes)
    if (url.includes('/exercices')) return Response.json(EXERCICES)
    if (url.includes('/a-rattraper')) return Response.json(retards)
    return Response.json([])
  })
})
afterEach(() => {
  vi.useRealTimers()
  Reflect.deleteProperty(document, 'elementsFromPoint')
})

function Adresse() {
  const { pathname, state } = useLocation()
  return <output data-testid="adresse">{`${pathname} ${Object.keys((state as object) ?? {}).join()}`}</output>
}

const ouvrir = async () => {
  rendre(
    <ContexteTheme value={{ id: 'large', animation: 'immobile' } as ContexteThemeValeur}>
      <CalendrierLarge />
      <Adresse />
    </ContexteTheme>,
  )
  await screen.findByRole('table')
}
const seance = (nom: RegExp) => screen.findByRole('button', { name: nom })
const fiche = (nom: string | RegExp) => screen.findByRole('region', { name: nom })
const jour = (nom: string) => screen.getByRole('cell', { name: nom })

describe('Le mois, thème Le large', () => {
  it('range chaque séance dans son jour, avec son type et son état dans le nom', async () => {
    await ouvrir()
    expect(await seance(/^Traction 3×3 cluster, Force, faite$/)).toBeInTheDocument()
    expect(within(jour('lundi 28 décembre')).getByRole('button')).toHaveAccessibleName(
      'Traction 4×3, Force, à venir, dans 4 jours',
    )
    expect(jour('jeudi 24 décembre')).toHaveAttribute('aria-current', 'date')
    expect(jour('jeudi 24 décembre')).toHaveTextContent('aujourd’hui')
    expect(screen.getAllByRole('columnheader')).toHaveLength(7)
  })

  it('compte les faites, les prévues et celles à rattraper, sans les mois voisins', async () => {
    seances = [
      FAITE,
      { ...FAITE, id: 2, date: '2026-12-11' },
      { ...FAITE, id: 3, date: '2026-11-30' },
    ] as never
    planning = [PREVUE, EN_RETARD, { ...PREVUE, rang_modele: 4, date: '2027-01-02' }] as never
    await ouvrir()
    expect(await screen.findByRole('button', { name: '2 faites' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '1 à venir' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '1 à rattraper' })).toBeInTheDocument()
  })

  it('le dit quand le mois est vide, avec ou sans filtre', async () => {
    seances = []
    planning = []
    await ouvrir()
    expect(await screen.findByText('Aucune séance ce mois-ci')).toBeVisible()
    await screen.findByRole('option', { name: 'Gainage' })
    await userEvent.selectOptions(screen.getByLabelText('Filtrer par exercice'), 'Gainage')
    expect(screen.getByText('Aucune séance avec cet exercice ce mois-ci')).toBeVisible()
  })

  it('le filtre ne garde que les séances de l’exercice', async () => {
    await ouvrir()
    await seance(/3×3 cluster/)
    await userEvent.selectOptions(screen.getByLabelText('Filtrer par exercice'), 'Gainage')
    expect(screen.queryByRole('button', { name: /3×3 cluster/ })).not.toBeInTheDocument()
  })

  it('un compte et un type isolent leurs séances, et se relâchent', async () => {
    await ouvrir()
    const faite = await seance(/3×3 cluster/)
    const bouton = screen.getByRole('button', { name: '1 à venir' })
    await userEvent.click(bouton)
    expect(bouton).toHaveAttribute('aria-pressed', 'true')
    expect(faite).toHaveAttribute('data-eteinte')
    await userEvent.click(bouton)
    expect(faite).not.toHaveAttribute('data-eteinte')
    await userEvent.click(screen.getByRole('button', { name: 'Volume' }))
    expect(faite).toHaveAttribute('data-eteinte')
  })

  it('change de mois, et revient à aujourd’hui', async () => {
    await ouvrir()
    await userEvent.click(screen.getByRole('button', { name: 'Mois suivant' }))
    expect(screen.getByRole('heading', { name: 'janvier 2027' })).toBeInTheDocument()
    await waitFor(() => expect(jour('jeudi 14 janvier')).toBeInTheDocument())
    await userEvent.click(screen.getByRole('button', { name: 'Aujourd’hui' }))
    expect(screen.getByRole('heading', { name: 'décembre 2026' })).toBeInTheDocument()
    expect(await seance(/3×3 cluster/)).toBeInTheDocument()
  })

  it('dit ce qui n’a pas pu être lu', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Panne de lecture'))
    await ouvrir()
    expect(await screen.findByRole('alert')).toHaveTextContent('Panne de lecture')
  })

  it('peint en dernier la séance qui vient d’être enregistrée, une seule fois, même dans un autre mois', async () => {
    seances = [{ ...FAITE, id: 9, date: '2026-10-14' }] as never
    noter({ id: 9, date: '2026-10-14' })
    await ouvrir()
    expect(screen.getByRole('heading', { name: 'octobre 2026' })).toBeInTheDocument()
    expect(await seance(/3×3 cluster/)).toHaveAttribute('data-fraiche')
    const { aPeindre } = await import('./calendrier/fraiche')
    expect(aPeindre()).toBeNull()
  })
})

describe('La fiche d’une séance faite', () => {
  it('s’ouvre dans la semaine : séries, records, renfo, note, muscles, programme', async () => {
    await ouvrir()
    await userEvent.click(await seance(/3×3 cluster/))
    const f = await fiche('Séance du mardi 8 décembre')
    expect(f).toHaveFocus()
    const series = within(f).getByRole('list', { name: 'Séries' })
    expect(series).toHaveTextContent('Traction lestée2×3 +30 kgeffort 9')
    expect(series).toHaveTextContent('1×2 +30 kgéchec')
    expect(f).toHaveTextContent('gainage, 2 séries')
    expect(f).toHaveTextContent('« Bonne forme »')
    expect(f).toHaveTextContent('Reconnue : Traction 4×3 du 8 déc., Pic')
    expect(within(f).getByText('ressenti').parentElement).toHaveTextContent('7/10')
    expect(within(f).getByText('max estimé, traction').parentElement).toHaveTextContent('+37,3 kg')
    expect(within(f).getByText('Grand dorsal').parentElement).toHaveTextContent('Grand dorsal1,7')
    expect(within(f).getByRole('link', { name: 'Modifier' })).toHaveAttribute(
      'href',
      '/streetlifting/saisie/1',
    )
  })

  it('Échap la referme et rend le focus à la séance', async () => {
    await ouvrir()
    const s = await seance(/3×3 cluster/)
    await userEvent.click(s)
    await fiche(/8 décembre/)
    expect(s).toHaveAttribute('aria-expanded', 'true')
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('region')).not.toBeInTheDocument())
    expect(s).toHaveFocus()
  })
})

describe('La fiche d’une séance prévue', () => {
  it('dit ce qu’il y a à faire et mène à la saisie', async () => {
    await ouvrir()
    await userEvent.click(await seance(/Traction 4×3/))
    const f = await fiche('Séance prévue : Traction 4×3')
    expect(f).toHaveTextContent('Lundi 28 décembre, dans 4 jours')
    expect(f).toHaveTextContent('4×3 +25 kgécrit +30 kg, effort visé 7')
    expect(f).toHaveTextContent('Descente lente')
    await userEvent.click(within(f).getByRole('button', { name: 'Saisir la séance' }))
    expect(screen.getByTestId('adresse')).toHaveTextContent('/streetlifting/saisie prevue')
  })

  it('se décale d’un geste à un jour libre, avec de quoi revenir en arrière', async () => {
    await ouvrir()
    await userEvent.click(await seance(/Traction 4×3/))
    const f = await fiche(/Traction 4×3/)
    await userEvent.click(within(f).getByRole('button', { name: 'Demain' }))
    await waitFor(() => expect(envoyes).toHaveLength(1))
    expect(envoyes[0]!.corps).toMatchObject({ action: 'deplacer', au: '2026-12-25', confirme: false })
    expect(await screen.findByText(/est décalée au 25 déc/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(envoyes.at(-1)!.corps).toMatchObject({ action: 'annuler' }))
  })

  it('ce que l’appli en dit prend la place des jours, et se confirme', async () => {
    reponse = { applique: false, avertissements: ['Deux séances lourdes de suite'] }
    await ouvrir()
    await userEvent.click(await seance(/Traction 4×3/))
    const f = await fiche(/Traction 4×3/)
    await userEvent.click(within(f).getByRole('button', { name: 'Demain' }))
    expect(await within(f).findByRole('alert')).toHaveTextContent('Deux séances lourdes de suite')
    expect(within(f).queryByRole('button', { name: 'Demain' })).not.toBeInTheDocument()
    const confirmer = within(f).getByRole('button', { name: 'Décaler quand même' })
    expect(confirmer).toHaveFocus()
    reponse = { applique: true }
    await userEvent.click(confirmer)
    await waitFor(() => expect(envoyes.at(-1)!.corps).toMatchObject({ au: '2026-12-25', confirme: true }))
  })

  it('s’abandonne', async () => {
    await ouvrir()
    await userEvent.click(await seance(/Traction 4×3/))
    await userEvent.click(
      within(await fiche(/Traction 4×3/)).getByRole('button', { name: 'Abandonner la séance' }),
    )
    await waitFor(() => expect(envoyes[0]?.corps).toMatchObject({ action: 'abandonner' }))
  })

  it('le compte à rattraper mène à la séance, même dans un autre mois', async () => {
    const vieille = { ...EN_RETARD, date: '2026-10-07' }
    planning = [PREVUE, vieille]
    retards = [vieille]
    await ouvrir()
    await userEvent.click(await screen.findByRole('button', { name: '1 à rattraper' }))
    expect(await fiche('Séance prévue : Dips 4×8')).toHaveTextContent('Mercredi 7 octobre, à rattraper')
    expect(screen.getByRole('heading', { name: 'octobre 2026' })).toBeInTheDocument()
  })
})

describe('Au clavier', () => {
  it('les flèches vont d’une séance à l’autre, sans quitter la page', async () => {
    await ouvrir()
    const premiere = await seance(/3×3 cluster/)
    premiere.focus()
    const libre = fireEvent.keyDown(premiere, { key: 'ArrowRight' })
    expect(libre).toBe(false)
    expect(await seance(/Dips 4×8/)).toHaveFocus()
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' })
    expect(await seance(/Traction 4×3/)).toHaveFocus()
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowUp' })
    expect(await seance(/Dips 4×8/)).toHaveFocus()
  })
})

describe('À la main', () => {
  const glisser = async (nom: RegExp, vers: string, lacher = true) => {
    const s = await seance(nom)
    // jsdom ne sait pas ce qu'il y a sous un point : on le lui dit.
    Object.assign(document, { elementsFromPoint: () => [jour(vers)] })
    fireEvent.pointerDown(s, { button: 0, pointerId: 1, pointerType: 'mouse', clientX: 10, clientY: 10 })
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 60, clientY: 60 })
    if (lacher) fireEvent.pointerUp(window, { pointerId: 1, clientX: 60, clientY: 60 })
  }

  it('n’écrit rien tant qu’elle est en main ; Échap la remet à sa place', async () => {
    await ouvrir()
    await glisser(/Traction 4×3/, 'mercredi 30 décembre', false)
    expect(jour('mercredi 30 décembre')).toHaveAttribute('data-vise')
    expect(screen.getAllByRole('button', { name: /Traction 4×3/ })).toHaveLength(1)
    await userEvent.keyboard('{Escape}')
    expect(jour('mercredi 30 décembre')).not.toHaveAttribute('data-vise')
    expect(envoyes).toHaveLength(0)
  })

  it('lâchée sur un jour, elle y est tout de suite, et s’annule', async () => {
    await ouvrir()
    await glisser(/Traction 4×3/, 'mercredi 30 décembre')
    expect(
      within(jour('mercredi 30 décembre')).getByRole('button', { name: /Traction 4×3/ }),
    ).toBeInTheDocument()
    await waitFor(() => expect(envoyes[0]?.corps).toMatchObject({ action: 'deplacer', au: '2026-12-30' }))
    expect(await screen.findByRole('button', { name: 'Annuler' })).toBeInTheDocument()
  })

  it('une séance à faire ne va pas dans le passé, une séance faite ne va pas dans le futur', async () => {
    await ouvrir()
    await glisser(/Traction 4×3/, 'mercredi 23 décembre')
    await glisser(/3×3 cluster/, 'mercredi 30 décembre')
    expect(envoyes).toHaveLength(0)
  })

  it('une séance faite se pose sur un autre jour passé, tout de suite, et revient', async () => {
    await ouvrir()
    await glisser(/3×3 cluster/, 'jeudi 10 décembre')
    expect(within(jour('jeudi 10 décembre')).getByRole('button', { name: /3×3 cluster/ })).toBeInTheDocument()
    await userEvent.click(await screen.findByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(envoyes).toHaveLength(2))
    expect(envoyes.map((e) => [e.methode, e.corps])).toEqual([
      ['PATCH', { date: '2026-12-10' }],
      ['PATCH', { date: '2026-12-08' }],
    ])
  })

  it('si l’appli prévient, elle reprend sa place et sa fiche pose la question', async () => {
    reponse = { applique: false, avertissements: ['Trop près du test'] }
    await ouvrir()
    await glisser(/Traction 4×3/, 'mercredi 30 décembre')
    const f = await fiche('Séance prévue : Traction 4×3')
    expect(within(f).getByRole('alert')).toHaveTextContent('Trop près du test')
    expect(f).toHaveTextContent('Mercredi 30 décembre')
    expect(
      within(jour('lundi 28 décembre')).getByRole('button', { name: /Traction 4×3/ }),
    ).toBeInTheDocument()
  })
})

describe('Agir sans ouvrir', () => {
  const gestes = async (nom: RegExp) => {
    await userEvent.hover(await seance(nom))
    return within(await screen.findByRole('group', { name: nom }))
  }

  it('modifier : la saisie pour une faite, ses exercices pour une prévue', async () => {
    await ouvrir()
    await userEvent.click((await gestes(/Traction 4×3/)).getByRole('button', { name: 'Modifier' }))
    const f = await fiche('Séance prévue : Traction 4×3')
    const reps = within(f).getByLabelText('Répétitions')
    await userEvent.clear(reps)
    await userEvent.type(reps, '2')
    await userEvent.click(within(f).getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() =>
      expect(envoyes[0]?.corps).toMatchObject({
        action: 'modifier',
        contenu: { exercices: [{ exercice_id: 1, series: 4, reps: 2, charge_kg: 25, rpe_cible: 7 }] },
      }),
    )
    await userEvent.click((await gestes(/3×3 cluster/)).getByRole('button', { name: 'Modifier' }))
    expect(screen.getByTestId('adresse')).toHaveTextContent('/streetlifting/saisie/1')
  })

  it('déplacer : chaque jour possible se choisit, au clic ou aux flèches', async () => {
    await ouvrir()
    await userEvent.click((await gestes(/3×3 cluster/)).getByRole('button', { name: 'Déplacer' }))
    expect(screen.getByText('« Traction 3×3 cluster » passe à quel jour ?')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'vendredi 25 décembre' })).not.toBeInTheDocument()
    const lundi = screen.getByRole('button', { name: 'lundi 7 décembre' })
    lundi.focus()
    fireEvent.keyDown(lundi, { key: 'ArrowRight' }) // le 8 est déjà le sien
    expect(screen.getByRole('button', { name: 'mercredi 9 décembre' })).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(envoyes[0]?.corps).toEqual({ date: '2026-12-09' }))
    expect(await screen.findByText('« Traction 3×3 cluster » passe au 9 déc.')).toBeInTheDocument()
  })

  it('Échap laisse la séance où elle est', async () => {
    await ouvrir()
    await userEvent.click((await gestes(/3×3 cluster/)).getByRole('button', { name: 'Déplacer' }))
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('button', { name: 'lundi 7 décembre' })).not.toBeInTheDocument()
    expect(envoyes).toHaveLength(0)
  })

  it('Suppr demande, Entrée supprime, « Annuler » a le focus et rétablit', async () => {
    await ouvrir()
    ;(await seance(/3×3 cluster/)).focus()
    await userEvent.keyboard('{Delete}')
    expect(
      screen.getByRole('alertdialog', { name: 'Supprimer « Traction 3×3 cluster » du mardi 8 décembre ?' }),
    ).toBeInTheDocument()
    seances = []
    await userEvent.keyboard('{Enter}')
    const annuler = await screen.findByRole('button', { name: 'Annuler' })
    await waitFor(() => expect(annuler).toHaveFocus())
    expect(envoyes[0]).toMatchObject({ methode: 'PATCH', corps: { supprimee: true } })
    await waitFor(() => expect(screen.queryByRole('button', { name: /3×3 cluster/ })).not.toBeInTheDocument())
    seances = [FAITE]
    await userEvent.click(annuler)
    expect(await seance(/3×3 cluster/)).toBeInTheDocument()
    expect(envoyes[1]!.corps).toEqual({ supprimee: false })
  })

  it('sur une fiche ouverte, la question se pose dans la fiche', async () => {
    await ouvrir()
    await userEvent.click(await seance(/Dips 4×8/))
    const f = await fiche(/Dips 4×8/)
    await userEvent.click(within(f).getByRole('button', { name: 'Supprimer' }))
    expect(screen.getAllByRole('alertdialog')).toHaveLength(1)
    await userEvent.click(
      within(within(f).getByRole('alertdialog')).getByRole('button', { name: 'Supprimer' }),
    )
    await waitFor(() => expect(envoyes[0]?.corps).toMatchObject({ action: 'retirer' }))
    await waitFor(() => expect(screen.queryByRole('region')).not.toBeInTheDocument())
  })

  it('une séance abandonnée se retire, et se reprend', async () => {
    planning = [{ ...EN_RETARD, statut: 'abandonnee' }] as never
    retards = []
    await ouvrir()
    await userEvent.click(await seance(/Dips 4×8/))
    const f = await fiche(/Dips 4×8/)
    expect(within(f).getByLabelText('La reprendre le')).toHaveValue('2026-12-24')
    await userEvent.click(within(f).getByRole('button', { name: 'Demain' }))
    await waitFor(() => expect(envoyes[0]?.corps).toMatchObject({ action: 'deplacer', au: '2026-12-25' }))
    await userEvent.click((await gestes(/Dips 4×8/)).getByRole('button', { name: 'Supprimer' }))
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Supprimer' }))
    await waitFor(() => expect(envoyes[1]?.corps).toMatchObject({ action: 'retirer' }))
  })

  it('une séance supprimée d’un autre mois revient depuis le pied, et le calendrier y va', async () => {
    supprimees = [
      { titre: 'Dips 5×5', date: '2026-10-07', type_seance: 'volume', supprimee_le: '', seance_id: 3 },
    ]
    await ouvrir()
    await userEvent.click(await screen.findByRole('button', { name: '1 supprimée' }))
    await userEvent.click(screen.getByRole('button', { name: 'Remettre Dips 5×5, mercredi 7 octobre' }))
    await waitFor(() => expect(envoyes[0]).toMatchObject({ methode: 'PATCH', corps: { supprimee: false } }))
    expect(screen.getByRole('heading', { name: 'octobre 2026' })).toBeInTheDocument()
  })
})

describe('Les périodes', () => {
  it('sur deux semaines, un seul bouton à son nom, qui l’ouvre', async () => {
    await ouvrir()
    const p = await screen.findByRole('button', { name: 'Pologne, du 12 déc. au 20 déc.' })
    await userEvent.click(p)
    const f = await fiche('Modifier la période')
    expect(within(f).getByLabelText('Ce qui se passe')).toHaveValue('Pologne')
    await userEvent.click(within(f).getByRole('radio', { name: 'Lavande' }))
    await userEvent.click(within(f).getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(envoyes[0]).toMatchObject({ methode: 'PUT', corps: { couleur: 'lavande' } }))
  })

  it('se colorie en deux touches, puis se nomme', async () => {
    periodes = []
    await ouvrir()
    await userEvent.click(screen.getByRole('button', { name: 'Colorier une période' }))
    expect(screen.getByText('À partir de quel jour ?')).toBeVisible()
    await userEvent.click(await screen.findByRole('button', { name: 'mardi 15 décembre' }))
    expect(screen.getByText('Jusqu’à quel jour ?')).toBeVisible()
    await userEvent.click(screen.getByRole('button', { name: 'jeudi 17 décembre' }))
    const f = await fiche('Nouvelle période')
    expect(within(f).getByLabelText('Premier jour')).toHaveValue('2026-12-15')
    expect(within(f).getByLabelText('Dernier jour')).toHaveValue('2026-12-17')
    expect(within(f).getByRole('button', { name: 'Enregistrer' })).toBeDisabled()
    await userEvent.type(within(f).getByLabelText('Ce qui se passe'), 'Repos')
    await userEvent.click(within(f).getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() =>
      expect(envoyes[0]).toMatchObject({
        methode: 'POST',
        corps: { debut: '2026-12-15', fin: '2026-12-17', libelle: 'Repos' },
      }),
    )
  })

  it('le coloriage se fait aux flèches et s’arrête à Échap', async () => {
    await ouvrir()
    await userEvent.click(screen.getByRole('button', { name: 'Colorier une période' }))
    const mardi = await screen.findByRole('button', { name: 'mardi 15 décembre' })
    mardi.focus()
    fireEvent.keyDown(mardi, { key: 'ArrowDown' })
    expect(screen.getByRole('button', { name: 'mardi 22 décembre' })).toHaveFocus()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('button', { name: 'mardi 15 décembre' })).not.toBeInTheDocument()
  })
})
