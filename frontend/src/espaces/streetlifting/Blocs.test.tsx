import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { rendre } from '../../test/rendu'
import { Blocs } from './Blocs'

const BLOC = {
  nom: 'Force',
  type: 'force',
  cycles: 2,
  objectifs: [
    { exercice: 'traction', valeur_cible_kg: 55, date_cible: '2027-02-15' },
    { exercice: 'dips', valeur_cible_kg: 70, date_cible: '2027-03-01' },
  ],
  seances: [
    {
      nom: 'A',
      date: '2027-01-04',
      exercices: [{ exercice: 'traction', series: [3, 5], reps: 5, rpe_cible: 8 }],
      renfo: [{ exercice: 'curl', series: 3 }],
    },
  ],
}

const APERCU = {
  bloc: BLOC,
  noms: { traction: 'Tractions', dips: 'Dips', curl: 'Curl' },
  avertissements: ['Texte réparé : espaces invisibles du copier-coller retirés.'],
  erreurs: [],
}

const IMPORTE = {
  id: 1,
  nom: 'Force',
  type: 'force',
  cycles: 2,
  seances: [],
  debut: '2026-12-07',
  fin: null,
  objectifs_ids: [3, 4],
  seances_realisees: 0,
  seances_total: 2,
  actif: true,
  objectifs_crees: ['55 kg de lest aux tractions', 'Dips : +70 kg'],
  objectifs_retrouves: [],
}

describe('Blocs : import', () => {
  let envois: { url: string; corps: unknown }[]
  let apercu: () => Response
  let enregistrement: () => Response

  beforeEach(() => {
    envois = []
    apercu = () => Response.json(APERCU)
    enregistrement = () => Response.json(IMPORTE, { status: 201 })
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (requete) => {
      const r = requete instanceof Request ? requete : new Request(String(requete))
      if (r.method !== 'POST') return Response.json([])
      envois.push({ url: new URL(r.url).pathname, corps: await r.json() })
      return r.url.endsWith('/apercu') ? apercu() : enregistrement()
    })
  })

  const zone = () => screen.getByRole('textbox', { name: /colle le bloc/i })
  const verifier = async (texte: string) => {
    fireEvent.change(zone(), { target: { value: texte } })
    await userEvent.click(screen.getByRole('button', { name: 'Vérifier' }))
  }

  it('montre ce qu’il a compris avant d’enregistrer quoi que ce soit', async () => {
    rendre(<Blocs />)
    await verifier('{ mon bloc }')

    const bloc = await screen.findByRole('region', { name: 'Aperçu du bloc' })
    expect(within(bloc).getByRole('heading', { name: 'Force' })).toBeInTheDocument()
    expect(bloc).toHaveTextContent('Tractions 3–5×5 RPE 8')
    expect(bloc).toHaveTextContent('Curl 3 séries')
    expect(bloc).toHaveTextContent('4 janv.')
    expect(bloc).toHaveTextContent('Objectif : Tractions, 55 kg')
    expect(bloc).toHaveTextContent('Objectif : Dips, 70 kg')
    expect(bloc).toHaveTextContent('1 point à vérifier')
    expect(envois).toEqual([{ url: '/api/streetlifting/blocs/apercu', corps: { texte: '{ mon bloc }' } }])
  })

  it('importe exactement ce que l’aperçu montre, puis dit ce qui est fait', async () => {
    rendre(<Blocs />)
    await verifier('{ mon bloc }')

    await userEvent.click(await screen.findByRole('button', { name: 'Importer ce bloc' }))

    expect(await screen.findByRole('status')).toHaveTextContent(
      '« Force » importé : 2 séances. Créé et rattaché : « 55 kg de lest aux tractions », « Dips : +70 kg ».',
    )
    expect(envois[1]).toEqual({ url: '/api/streetlifting/blocs', corps: BLOC })
    expect(zone()).toHaveValue('')
  })

  it('lance la lecture dès qu’on colle dans la zone vide', async () => {
    rendre(<Blocs />)

    fireEvent.paste(zone(), { clipboardData: { getData: () => '{ collé }' } })

    expect(await screen.findByRole('region', { name: 'Aperçu du bloc' })).toBeInTheDocument()
    expect(envois[0]?.corps).toEqual({ texte: '{ collé }' })
    expect(zone()).toHaveValue('{ collé }')
  })

  it('lit le presse-papiers d’un clic', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { readText: async () => '{ presse-papiers }' },
    })
    rendre(<Blocs />)

    await userEvent.click(screen.getByRole('button', { name: 'Coller' }))

    expect(await screen.findByRole('region', { name: 'Aperçu du bloc' })).toBeInTheDocument()
    expect(envois[0]?.corps).toEqual({ texte: '{ presse-papiers }' })
  })

  it('propose Ctrl+V quand le navigateur refuse le presse-papiers', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        readText: async () => {
          throw new Error('refusé')
        },
      },
    })
    rendre(<Blocs />)

    await userEvent.click(screen.getByRole('button', { name: 'Coller' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Ctrl+V')
    expect(zone()).toHaveFocus()
    expect(envois).toEqual([])
  })

  it('dit la ligne, la colonne et la correction quand le texte est cassé', async () => {
    apercu = () =>
      Response.json({
        bloc: null,
        noms: {},
        avertissements: [],
        erreurs: [
          { message: 'Il manque « : » après « type ».', ligne: 3, colonne: 10, correction: 'Écris …' },
        ],
      })
    rendre(<Blocs />)
    await verifier('{ cassé')

    const alerte = await screen.findByRole('alert')
    expect(alerte).toHaveTextContent('Ligne 3, colonne 10 : Il manque « : » après « type ».')
    expect(alerte).toHaveTextContent('Écris …')
    expect(screen.queryByRole('button', { name: 'Importer ce bloc' })).not.toBeInTheDocument()
  })

  it('garde l’aperçu et montre l’erreur du serveur si l’enregistrement échoue', async () => {
    enregistrement = () => Response.json({ detail: 'Refusé.' }, { status: 422 })
    rendre(<Blocs />)
    await verifier('{ mon bloc }')

    await userEvent.click(await screen.findByRole('button', { name: 'Importer ce bloc' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Refusé.')
    expect(screen.getByRole('region', { name: 'Aperçu du bloc' })).toBeInTheDocument()
  })

  it('rattache le bloc à l’objectif depuis lequel on importe', async () => {
    const objectif = { id: 7, titre: 'Traction +45 kg' }
    vi.mocked(globalThis.fetch).mockImplementation(async (requete) => {
      const r = requete instanceof Request ? requete : new Request(String(requete))
      if (r.method !== 'POST') return Response.json(r.url.endsWith('/api/objectifs') ? [objectif] : [])
      envois.push({ url: new URL(r.url).pathname, corps: await r.json() })
      return r.url.endsWith('/apercu')
        ? apercu()
        : Response.json({ ...IMPORTE, objectifs_crees: ['Dips : +70 kg'] }, { status: 201 })
    })
    rendre(<Blocs />, { adresse: '/objectifs/blocs?objectif=7' })
    expect(await screen.findByText('Traction +45 kg')).toBeInTheDocument()
    await verifier('{ mon bloc }')

    await userEvent.click(await screen.findByRole('button', { name: 'Importer ce bloc' }))

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Rattaché, déjà existant : « Traction +45 kg ».',
    )
    expect(envois[1]?.corps).toMatchObject({ objectif_id: 7, objectifs: BLOC.objectifs })
  })

  it('oublie l’aperçu dès que le texte change', async () => {
    rendre(<Blocs />)
    await verifier('{ mon bloc }')
    await screen.findByRole('region', { name: 'Aperçu du bloc' })

    fireEvent.change(zone(), { target: { value: '{ autre }' } })

    expect(screen.queryByRole('region', { name: 'Aperçu du bloc' })).not.toBeInTheDocument()
  })
})

describe('Blocs : objectifs, un par mouvement', () => {
  const objectif = (id: number, titre: string, exercice_id: number) => ({ id, titre, exercice_id })
  let modifications: unknown[]

  beforeEach(() => {
    modifications = []
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (requete) => {
      const r = requete instanceof Request ? requete : new Request(String(requete))
      if (r.method === 'PATCH') {
        modifications.push(await r.json())
        return Response.json(IMPORTE)
      }
      return Response.json(
        r.url.endsWith('/api/objectifs')
          ? [objectif(3, 'Traction +55', 1), objectif(4, 'Dips +70', 2), objectif(5, 'Traction +60', 1)]
          : [IMPORTE],
      )
    })
  })

  it('en choisir un autre pour le même mouvement remplace le premier, sans toucher aux autres', async () => {
    rendre(<Blocs />)

    await userEvent.selectOptions(await screen.findByLabelText('Rattacher un objectif'), 'Traction +60')

    expect(modifications).toEqual([{ rouvrir: false, objectifs_ids: [4, 5] }])
  })

  it('se détache un par un', async () => {
    rendre(<Blocs />)

    await userEvent.click(await screen.findByRole('button', { name: 'Détacher Traction +55' }))

    expect(modifications).toEqual([{ rouvrir: false, objectifs_ids: [4] }])
  })
})

describe('Blocs : où en est le programme', () => {
  it('montre les séances reconnues et ce qui change dans la suite', async () => {
    const phrase = 'Traction lestée : 5 % de moins que ton programme'
    const suivi = {
      ...IMPORTE,
      seances: [
        { nom: 'A', titre: 'Traction 4×6', date: '2026-12-11', consigne: 'VOLUME', exercices: [] },
        { nom: 'B', titre: 'Traction 3×5', date: '2026-12-23', exercices: [] },
      ],
      faites: [{ rang_modele: 0, seance_id: 4, date: '2026-12-12' }],
      adaptations: [phrase],
    }
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (requete) => {
      const url = requete instanceof Request ? requete.url : String(requete)
      return Response.json(url.endsWith('/blocs') ? [suivi] : [])
    })
    rendre(<Blocs />)

    expect(await screen.findByText(phrase)).toBeInTheDocument()
    expect(screen.getByText(/VOLUME/)).toHaveTextContent('Faite le 12 déc. · 11 déc. · VOLUME')
    expect(screen.getAllByText(/Faite le/)).toHaveLength(1)
  })
})
