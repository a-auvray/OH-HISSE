import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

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

const lu = (extra: object = {}) => ({
  bloc: BLOC,
  action: 'ajouter',
  existant: null,
  bilan: null,
  avertissements: [],
  erreurs: [],
  ...extra,
})

const APERCU = {
  blocs: [lu()],
  inchanges: [],
  existants: [{ id: 9, nom: 'Force' }],
  noms: { traction: 'Tractions', dips: 'Dips', curl: 'Curl' },
  avertissements: ['Texte réparé : espaces invisibles du copier-coller retirés.'],
  erreurs: [],
}

const FAIT = {
  ajoutes: ['Force'],
  remplaces: [],
  ignores: [],
  objectifs_crees: ['55 kg de lest aux tractions', 'Dips : +70 kg'],
  objectifs_retrouves: [],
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

/** Ouvre « Régler ce programme », où sont rangés les objectifs, la fin et la suppression. */
async function regler() {
  await userEvent.click(await screen.findByText('Régler ce programme'))
}

describe('Blocs : import', () => {
  let envois: { url: string; corps: unknown }[]
  let apercu: () => Response
  let enregistrement: () => Response

  beforeEach(() => {
    envois = []
    apercu = () => Response.json(APERCU)
    enregistrement = () => Response.json(FAIT, { status: 201 })
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (requete) => {
      const r = requete instanceof Request ? requete : new Request(String(requete))
      if (r.method !== 'POST') return Response.json([])
      envois.push({ url: new URL(r.url).pathname, corps: await r.json() })
      return r.url.endsWith('/apercu') ? apercu() : enregistrement()
    })
  })

  const zone = () => screen.getByRole('textbox', { name: /colle le texte/i })
  // Sans aucun programme, la place pour en ajouter un s'ouvre d'elle-même.
  const zonePrete = () => screen.findByRole('textbox', { name: /colle le texte/i })
  const verifier = async (texte: string) => {
    fireEvent.change(await zonePrete(), { target: { value: texte } })
    await userEvent.click(screen.getByRole('button', { name: 'Vérifier' }))
  }

  it('montre ce qu’il a compris avant d’enregistrer quoi que ce soit', async () => {
    rendre(<Blocs />)
    await verifier('{ mon bloc }')

    const bloc = await screen.findByRole('region', { name: 'Aperçu de l’import' })
    expect(within(bloc).getByRole('heading', { name: 'Force' })).toBeInTheDocument()
    expect(bloc).toHaveTextContent('Tractions 3–5×5 RPE 8')
    expect(bloc).toHaveTextContent('Curl 3 séries')
    expect(bloc).toHaveTextContent('4 janv.')
    expect(bloc).toHaveTextContent('Objectif : Tractions, 55 kg')
    expect(bloc).toHaveTextContent('Objectif : Dips, 70 kg')
    expect(bloc).toHaveTextContent('1 point à vérifier')
    expect(envois).toEqual([
      { url: '/api/streetlifting/blocs/import/apercu', corps: { texte: '{ mon bloc }', choix: {} } },
    ])
  })

  it('importe exactement ce que l’aperçu montre, puis dit ce qui est fait', async () => {
    rendre(<Blocs />)
    await verifier('{ mon bloc }')

    await userEvent.click(await screen.findByRole('button', { name: 'Importer ce bloc' }))

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Ajouté : « Force ». Objectif créé et rattaché : « 55 kg de lest aux tractions », « Dips : +70 kg ».',
    )
    expect(envois[1]).toEqual({
      url: '/api/streetlifting/blocs/import',
      corps: { texte: '{ mon bloc }', choix: {}, objectif_id: null },
    })
    expect(zone()).toHaveValue('')
  })

  it('lance la lecture dès qu’on colle dans la zone vide', async () => {
    rendre(<Blocs />)

    fireEvent.paste(await zonePrete(), { clipboardData: { getData: () => '{ collé }' } })

    expect(await screen.findByRole('region', { name: 'Aperçu de l’import' })).toBeInTheDocument()
    expect(envois[0]?.corps).toEqual({ texte: '{ collé }', choix: {} })
    expect(zone()).toHaveValue('{ collé }')
  })

  it('lit le presse-papiers d’un clic', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { readText: async () => '{ presse-papiers }' },
    })
    rendre(<Blocs />)

    await userEvent.click(await screen.findByRole('button', { name: 'Coller' }))

    expect(await screen.findByRole('region', { name: 'Aperçu de l’import' })).toBeInTheDocument()
    expect(envois[0]?.corps).toEqual({ texte: '{ presse-papiers }', choix: {} })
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

    await userEvent.click(await screen.findByRole('button', { name: 'Coller' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Ctrl+V')
    expect(zone()).toHaveFocus()
    expect(envois).toEqual([])
  })

  it('dit la ligne, la colonne et la correction quand le texte est cassé', async () => {
    apercu = () =>
      Response.json({
        blocs: [],
        inchanges: [],
        existants: [],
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
    expect(screen.getByRole('region', { name: 'Aperçu de l’import' })).toBeInTheDocument()
  })

  it('rattache le bloc à l’objectif depuis lequel on importe', async () => {
    const objectif = { id: 7, titre: 'Traction +45 kg' }
    vi.mocked(globalThis.fetch).mockImplementation(async (requete) => {
      const r = requete instanceof Request ? requete : new Request(String(requete))
      if (r.method !== 'POST') return Response.json(r.url.endsWith('/api/objectifs') ? [objectif] : [])
      envois.push({ url: new URL(r.url).pathname, corps: await r.json() })
      return r.url.endsWith('/apercu')
        ? apercu()
        : Response.json({ ...FAIT, objectifs_crees: ['Dips : +70 kg'] }, { status: 201 })
    })
    rendre(<Blocs />, { adresse: '/objectifs/blocs?objectif=7' })
    expect(await screen.findByText('Traction +45 kg')).toBeInTheDocument()
    await verifier('{ mon bloc }')

    await userEvent.click(await screen.findByRole('button', { name: 'Importer ce bloc' }))

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Objectif rattaché, déjà existant : « Traction +45 kg ».',
    )
    expect(envois[1]?.corps).toMatchObject({ objectif_id: 7 })
  })

  it('oublie l’aperçu dès que le texte change', async () => {
    rendre(<Blocs />)
    await verifier('{ mon bloc }')
    await screen.findByRole('region', { name: 'Aperçu de l’import' })

    fireEvent.change(zone(), { target: { value: '{ autre }' } })

    expect(screen.queryByRole('region', { name: 'Aperçu de l’import' })).not.toBeInTheDocument()
  })
})

describe('Blocs : plusieurs à la fois', () => {
  const plusieurs = {
    ...APERCU,
    avertissements: [],
    inchanges: [{ id: 12, nom: 'Muscle-up' }],
    blocs: [
      lu({
        action: 'remplacer',
        existant: { id: 9, nom: 'Force' },
        bilan: { faites: 2, inchangees: 1, modifiees: 2, ajoutees: 3, retirees: ['Traction 5×5'] },
      }),
      lu({ bloc: { ...BLOC, nom: 'Volume' }, avertissements: ['Une séance est déjà passée.'] }),
      lu({ bloc: { ...BLOC, nom: 'Dips' }, action: 'ignorer', existant: { id: 10, nom: 'Dips' } }),
      lu({ bloc: null, action: 'ignorer', erreurs: [{ champ: 'seances', message: 'Aucune séance.' }] }),
    ],
  }
  let envois: { url: string; corps: Record<string, unknown> }[]

  beforeEach(async () => {
    envois = []
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (requete) => {
      const r = requete instanceof Request ? requete : new Request(String(requete))
      if (r.url.endsWith('/pour-ia')) return Response.json({ message: 'Tu es…', contenu: '{}' })
      if (r.method !== 'POST') return Response.json([])
      envois.push({ url: new URL(r.url).pathname, corps: await r.json() })
      return r.url.endsWith('/apercu')
        ? Response.json(plusieurs)
        : Response.json({ ...FAIT, ajoutes: ['Volume'], remplaces: ['Force'], objectifs_crees: [] })
    })
    rendre(<Blocs />)
    fireEvent.paste(await screen.findByRole('textbox', { name: /colle le texte/i }), {
      clipboardData: { getData: () => 'texte' },
    })
    await screen.findByRole('region', { name: 'Aperçu de l’import' })
  })

  it('dit pour chaque bloc ce qui se passera, et ce qui reste', () => {
    const force = screen.getByRole('article', { name: 'Force' })
    expect(force).toHaveTextContent('Remplacé')
    expect(force).toHaveTextContent('2 séances déjà faites : on n’y touche pas')
    expect(force).toHaveTextContent('1 séance sans changement')
    expect(force).toHaveTextContent('2 séances modifiées')
    expect(force).toHaveTextContent('3 séances en plus')
    expect(force).toHaveTextContent('1 séance en moins : Traction 5×5')
    expect(screen.getByRole('article', { name: 'Volume' })).toHaveTextContent('Ajouté')
    expect(screen.getByRole('article', { name: 'Dips' })).toHaveTextContent('Déjà dans l’appli')
    expect(screen.getByText('Bloc 4 illisible')).toBeInTheDocument()
    expect(screen.getByText(/gardé tel quel/)).toHaveTextContent('« Muscle-up »')
  })

  it('refait l’aperçu quand on choisit autrement, puis importe avec ce choix', async () => {
    const force = screen.getByRole('article', { name: 'Force' })
    await userEvent.selectOptions(within(force).getByLabelText('À l’import'), 'Ajouter')
    expect(envois[1]?.corps).toEqual({ texte: 'texte', choix: { 0: 'ajouter' } })

    const volume = await screen.findByRole('article', { name: 'Volume' })
    await userEvent.selectOptions(within(volume).getByLabelText('À l’import'), 'Remplacer « Force »')
    expect(envois[2]?.corps).toEqual({ texte: 'texte', choix: { 0: 'ajouter', 1: 9 } })

    await userEvent.click(await screen.findByRole('button', { name: 'Importer les 2 blocs' }))
    expect(envois[3]?.corps).toEqual({
      texte: 'texte',
      choix: { 0: 'ajouter', 1: 9 },
      objectif_id: null,
    })
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Ajouté : « Volume ». Remplacé, séances faites gardées : « Force ».',
    )
  })

  it('copie le message pour l’IA, ou le montre si la copie est refusée', async () => {
    const writeText = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('non'))
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    const bouton = screen.getByRole('button', { name: 'Copier le message pour l’IA' })

    fireEvent.click(bouton)
    expect(await screen.findByText(/Message copié/)).toBeInTheDocument()
    expect(writeText).toHaveBeenCalledWith('Tu es…')

    fireEvent.click(bouton)
    expect(await screen.findByLabelText('Message pour l’IA')).toHaveValue('Tu es…')
  })
})

describe('Blocs : revenir à la version d’avant', () => {
  it('demande confirmation, puis remet le bloc', async () => {
    const envois: string[] = []
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (requete) => {
      const r = requete instanceof Request ? requete : new Request(String(requete))
      if (r.method === 'POST') envois.push(new URL(r.url).pathname)
      const bloc = { ...IMPORTE, fin_prevue: '2027-02-05', remplacee_le: '2026-12-23T10:00:00Z' }
      return Response.json(r.method === 'POST' ? bloc : r.url.endsWith('/blocs') ? [bloc] : [])
    })
    rendre(<Blocs />)
    await regler()

    expect(screen.getByText(/Remplacé par un import le 23 déc/)).toBeInTheDocument()
    expect(screen.getByText(/Fin le/)).toHaveTextContent('5 févr.')
    expect(screen.getByText(/^Force, du 7 déc/)).toHaveTextContent('au 5 févr., 2 cycles')
    await userEvent.click(screen.getByRole('button', { name: 'Revenir à la version d’avant' }))
    expect(envois).toEqual([])
    await userEvent.click(screen.getByRole('button', { name: 'Confirmer le retour' }))

    expect(envois).toEqual(['/api/streetlifting/blocs/1/revenir'])
    expect(await screen.findByRole('button', { name: 'Revenir à la version d’avant' })).toBeInTheDocument()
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
    await regler()
    expect(await screen.findByText('pour « Traction +55 », « Dips +70 »')).toBeInTheDocument()

    await userEvent.selectOptions(screen.getByLabelText('Rattacher un objectif'), 'Traction +60')

    expect(modifications).toEqual([{ rouvrir: false, objectifs_ids: [4, 5] }])
  })

  it('se détache un par un', async () => {
    rendre(<Blocs />)
    await regler()

    await userEvent.click(await screen.findByRole('button', { name: 'Détacher Traction +55' }))

    expect(modifications).toEqual([{ rouvrir: false, objectifs_ids: [4] }])
  })
})

describe('Blocs : où en est le programme', () => {
  const PHRASE = 'Traction lestée : 5 % de moins que ton programme'
  const SUIVI = {
    ...IMPORTE,
    cycles: 1,
    objectifs_ids: [],
    fin_prevue: '2027-01-02',
    seances: [
      { nom: 'A', titre: 'Traction 4×6', date: '2026-12-11', type_seance: 'volume', exercices: [] },
      {
        nom: 'B',
        titre: 'Traction 3×5',
        date: '2026-12-23',
        consigne: '2 — Mer. 23 déc. | Maison | VOLUME pronation : 3×5 @ 15 kg, descente 3 s',
        exercices: [{ exercice: 'traction', series: 3, reps: 5, rpe_cible: 6 }],
      },
      {
        nom: 'C',
        titre: 'Traction 3×1',
        date: '2026-12-28',
        type_seance: 'force',
        consigne: '3 — Lun. 28 déc. | Salle | ACTIVATION : 3 singles @ 30 kg',
        exercices: [],
      },
    ],
    faites: [{ rang_modele: 0, seance_id: 4, date: '2026-12-12' }],
    changements: [
      {
        rang_modele: 1,
        abandonnee: true,
        prevue_le: '2026-12-23',
        journal: [{ action: 'abandonner', du: '2026-12-23', au: null, fait_le: '2026-12-27', annule: false }],
      },
    ],
    adaptations: [PHRASE],
  }

  const servir = (blocs: unknown[]) =>
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (requete) => {
      const url = requete instanceof Request ? requete.url : String(requete)
      return Response.json(url.endsWith('/blocs') ? blocs : [])
    })

  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 28, 12) }))
  afterEach(() => vi.useRealTimers())

  it('dit où j’en suis, ce qui change dans la suite et la prochaine séance', async () => {
    servir([SUIVI])
    rendre(<Blocs />)

    expect(await screen.findByText(PHRASE)).toBeInTheDocument()
    expect(screen.getByText('1 séance faite, 1 à venir, 1 abandonnée. Fin le 2 janv.')).toBeInTheDocument()
    const prochaine = screen.getByRole('region', { name: 'Prochaine séance' })
    expect(prochaine).toHaveTextContent('Prochaine séance, aujourd’hui')
    expect(prochaine).toHaveTextContent('Traction 3×1')
    expect(prochaine).toHaveTextContent('3 singles à 30 kg. Salle.')
    expect(screen.getByRole('link', { name: 'Ouvrir la séance' })).toHaveAttribute(
      'href',
      '/streetlifting/seance-du-jour',
    )
  })

  it('met chaque séance sur une ligne courte, et sa consigne sous un toucher', async () => {
    servir([SUIVI])
    rendre(<Blocs />)

    const lignes = within(await screen.findByRole('list', { name: 'Les séances' })).getAllByRole('listitem')
    expect(lignes.map((l) => l.querySelector('summary')!.textContent)).toEqual([
      'Traction 4×6faite12 déc.',
      'Traction 3×5abandonnée23 déc.',
      'Traction 3×1prochaine28 déc.',
    ])
    const abandonnee = lignes[1]!.querySelector('details')!
    expect(abandonnee).not.toHaveAttribute('open')
    await userEvent.click(within(abandonnee).getByText('Traction 3×5'))
    expect(abandonnee).toHaveAttribute('open')
    expect(abandonnee).toHaveTextContent('Volume pronation : 3×5 à 15 kg, descente 3 s')
    expect(abandonnee).toHaveTextContent('Maison, prévue mer. 23 déc.')
    expect(abandonnee).toHaveTextContent('RPE visé 6')
    // La date prévue reste dite quand la séance a été faite un autre jour.
    expect(lignes[0]).toHaveTextContent('Prévue vendredi 11 décembre')
  })

  it('garde ouverte à un geste la place pour ajouter un programme', async () => {
    servir([SUIVI])
    rendre(<Blocs />)

    const bouton = await screen.findByRole('button', { name: '+ Ajouter un programme' })
    expect(bouton).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('button', { name: 'Coller' })).not.toBeInTheDocument()

    await userEvent.click(bouton)
    fireEvent.change(screen.getByRole('textbox', { name: /colle le texte/i }), { target: { value: 'abc' } })
    expect(screen.getByRole('button', { name: 'Copier le message pour l’IA' })).toBeInTheDocument()
    expect(screen.getByText('Le format attendu')).toBeInTheDocument()

    // Refermer par mégarde ne perd pas ce qu'on a collé.
    await userEvent.click(screen.getByRole('button', { name: 'Fermer' }))
    await userEvent.click(screen.getByRole('button', { name: '+ Ajouter un programme' }))
    expect(screen.getByRole('textbox', { name: /colle le texte/i })).toHaveValue('abc')
  })

  it('montre le programme en cours, et range les autres sous leur nom', async () => {
    servir([
      {
        ...SUIVI,
        id: 7,
        nom: 'Ancien',
        actif: false,
        debut: '2026-10-01',
        fin: '2026-11-20',
        adaptations: [],
      },
      SUIVI,
    ])
    rendre(<Blocs />)

    expect(await screen.findByRole('heading', { level: 2, name: 'Force' })).toBeInTheDocument()
    const autres = within(screen.getByRole('region', { name: 'Autres programmes' }))
    expect(autres.getByText('terminé le 20 nov.')).toBeInTheDocument()
    await userEvent.click(autres.getByText('Ancien'))
    await userEvent.click(autres.getByText('Régler ce programme'))
    expect(autres.getByRole('button', { name: 'Rouvrir le bloc' })).toBeInTheDocument()
  })

  it('ouvre sur le programme dont la séance vient en premier, et annonce celui qui va commencer', async () => {
    const seance = (date: string) => [{ nom: 'X', titre: `Le ${date}`, date, exercices: [] }]
    const autre = { ...SUIVI, faites: [], changements: [], adaptations: [] }
    servir([
      { ...autre, id: 11, nom: 'Futur', actif: false, debut: '2027-02-01', seances: seance('2027-02-01') },
      { ...autre, id: 12, nom: 'Dips', debut: '2026-12-20', seances: seance('2026-12-30') },
      { ...autre, id: 13, nom: 'Traction', debut: '2026-12-10', seances: seance('2026-12-28') },
    ])
    rendre(<Blocs />)

    expect(await screen.findByRole('heading', { level: 2, name: 'Traction' })).toBeInTheDocument()
    const autres = screen.getByRole('region', { name: 'Autres programmes' })
    expect(autres).toHaveTextContent(/Dipsen cours, fin le 2 janv\..*Futurà partir du 1 févr\./)
  })

  it('signale une séance à rattraper avant toute autre', async () => {
    servir([{ ...SUIVI, changements: [] }])
    rendre(<Blocs />)

    const prochaine = await screen.findByRole('region', { name: 'Prochaine séance' })
    expect(prochaine).toHaveTextContent('À rattraper, prévue le 23 déc.')
    expect(prochaine).toHaveTextContent('Traction 3×5')
  })

  it('replie les séances lointaines d’un programme de plusieurs mois, sans en perdre une', async () => {
    const seances = Array.from({ length: 30 }, (_, i) => ({ nom: `S${i + 1}`, exercices: [] }))
    const faites = Array.from({ length: 6 }, (_, i) => ({ rang_modele: i, seance_id: i, date: '2026-12-01' }))
    servir([{ ...SUIVI, seances, faites, changements: [], adaptations: [] }])
    rendre(<Blocs />)

    expect(await screen.findByText('Les séances d’avant')).toBeInTheDocument()
    expect(screen.getByText('Les séances d’après')).toBeInTheDocument()
    expect(document.querySelectorAll('ol > li')).toHaveLength(30)
    expect(within(screen.getByRole('list', { name: 'Les séances' })).getAllByRole('listitem')).toHaveLength(
      10,
    )
  })
})
