import { describe, expect, it } from 'vitest'

import type { SeanceDuJour, SeanceLue } from '../../api/types'
import {
  ajusterBackoffs,
  changerPriseDeRep,
  chargeBackoff,
  depuisPrevue,
  depuisSeance,
  depuisSeanceDuJour,
  formulaireVierge,
  ligneVide,
  moduleDe,
  prisesParRep,
  recopier,
  topSetEtBackoffs,
  versEcriture,
} from './formulaire'

const SEANCE_DU_JOUR: SeanceDuJour = {
  bloc: { id: 4, nom: 'Force', type: 'force', numero: 3, total: 18, rang_modele: 2 },
  nom: 'C — Singles',
  poids: { kg: 75, a_jour: true },
  propositions: [
    {
      exercice_id: 1,
      exercice: 'Tractions',
      series: 3,
      reps: 1,
      rpe_cible: 9,
      lest_kg: 45,
      justifications: [],
    },
    {
      exercice_id: 2,
      exercice: 'Dips',
      series: 2,
      reps: 1,
      rpe_cible: 9,
      lest_kg: null,
      justifications: [],
    },
  ],
}

describe('formulaire de séance', () => {
  it('reprend la séance du jour avec le prévu', () => {
    const f = depuisSeanceDuJour(SEANCE_DU_JOUR)

    expect(f.bloc_id).toBe(4)
    expect(f.rang_modele).toBe(2)
    expect(f.groupes.map((g) => g.series.length)).toEqual([3, 2])
    expect(f.groupes[0]?.series[0]).toMatchObject({ reps: '1', lest: '45', rpe: '' })
    expect(f.groupes[1]?.series[0]?.lest).toBe('') // charge à choisir
  })

  it('exige les répétitions avant l’envoi', () => {
    const f = formulaireVierge(1)

    expect(versEcriture(f)).toEqual(['Exercice 1, série 1 : nombre de répétitions manquant.'])
  })

  it('envoie prévu et réalisé, lest décimal à la française', () => {
    const f = depuisSeanceDuJour(SEANCE_DU_JOUR)
    for (const g of f.groupes) for (const s of g.series) Object.assign(s, { lest: '46,25', rpe: '9.5' })

    const corps = versEcriture(f)

    expect(Array.isArray(corps)).toBe(false)
    if (Array.isArray(corps)) return
    expect(corps.series).toHaveLength(5)
    expect(corps.series?.[0]).toMatchObject({
      exercice_id: 1,
      reps: 1,
      lest_kg: 46.25,
      rpe: 9.5,
      reps_prevues: 1,
      lest_prevu_kg: 45,
      rpe_cible: 9,
    })
    expect(corps.nom).toBe('C — Singles')
  })

  it('regroupe les séries consécutives d’un même exercice', () => {
    const seance = {
      id: 1,
      date: '2026-11-16',
      nom: null,
      ressenti: 7,
      note: null,
      bloc_id: null,
      rang_modele: null,
      poids_du_corps_kg: 75,
      poids_a_jour: true,
      records: [],
      renfo: [],
      series: [
        {
          id: 1,
          ordre: 0,
          exercice_id: 1,
          reps: 5,
          lest_kg: 20,
          rpe: 8,
          echec: false,
          type_serie: 'travail',
        },
        {
          id: 2,
          ordre: 1,
          exercice_id: 1,
          reps: 5,
          lest_kg: 20,
          rpe: 8.5,
          echec: false,
          type_serie: 'travail',
        },
        {
          id: 3,
          ordre: 2,
          exercice_id: 2,
          reps: 8,
          lest_kg: 30,
          rpe: null,
          echec: false,
          type_serie: 'travail',
        },
      ],
    } as SeanceLue

    const f = depuisSeance(seance)

    expect(f.groupes.map((g) => [g.exercice_id, g.series.length])).toEqual([
      [1, 2],
      [2, 1],
    ])
    expect(f.groupes[1]?.series[0]?.rpe).toBe('')
  })

  it('garde prise, back-off et renfo quand on rouvre une séance pour la modifier', () => {
    const seance = {
      id: 2,
      date: '2026-12-07',
      nom: null,
      ressenti: null,
      note: null,
      bloc_id: null,
      rang_modele: null,
      poids_du_corps_kg: 75,
      poids_a_jour: true,
      records: [],
      renfo: [{ id: 1, exercice_id: 6, series: 3 }],
      series: [
        {
          id: 1,
          ordre: 0,
          exercice_id: 1,
          reps: 5,
          lest_kg: 20,
          rpe: 8,
          echec: false,
          prise: 'supination',
          type_serie: 'travail',
        },
        {
          id: 2,
          ordre: 1,
          exercice_id: 2,
          reps: 8,
          lest_kg: 30,
          rpe: 7,
          echec: false,
          prise: null,
          type_serie: 'travail',
        },
        {
          id: 3,
          ordre: 2,
          exercice_id: 1,
          reps: 10,
          lest_kg: 0,
          rpe: 6,
          echec: false,
          prise: 'neutre',
          type_serie: 'backoff',
        },
      ],
    } as SeanceLue

    const f = depuisSeance(seance)
    // Le back-off, posé après les dips, forme son propre groupe : on ne le recolle pas aux tractions.
    expect(f.groupes.map((g) => g.exercice_id)).toEqual([1, 2, 1])
    expect(f.groupes[2]?.series[0]).toMatchObject({ prise: 'neutre', typeSerie: 'backoff' })

    const corps = versEcriture(f)
    if (Array.isArray(corps)) throw new Error(corps.join(' '))
    expect(corps.series?.map((s) => [s.prise, s.type_serie])).toEqual([
      ['supination', 'travail'],
      [null, 'travail'],
      ['neutre', 'backoff'],
    ])
    expect(corps.renfo).toEqual([{ exercice_id: 6, series: 3 }])
  })

  it('accepte une séance de renfo seul', () => {
    const f = formulaireVierge(1)
    f.groupes = []
    f.renfo = [{ cle: 'r1', exercice_id: 6, series: 4 }]

    const corps = versEcriture(f)

    expect(Array.isArray(corps)).toBe(false)
  })
})

describe('modules', () => {
  const ligne = (reps: string, rpe = '') => ({ ...ligneVide(), reps, rpe })

  it('recopie une correction vers les séries suivantes restées identiques et pas encore faites', () => {
    const series = [ligne('5'), ligne('5'), ligne('5', '8'), ligne('5')]

    const apres = recopier(series, series[0]!.cle, 'reps', '3')

    expect(apres.map((s) => s.reps)).toEqual(['3', '3', '5', '5'])
  })

  it('ne remonte jamais vers les séries précédentes', () => {
    const series = [ligne('5'), ligne('5')]

    expect(recopier(series, series[1]!.cle, 'reps', '8').map((s) => s.reps)).toEqual(['5', '8'])
  })

  it('range une ancienne séance d’après l’exercice, sans lui inventer de module à l’envoi', () => {
    const f = formulaireVierge(1)
    f.groupes[0]!.series[0]!.reps = '5'

    expect(moduleDe(f.groupes[0]!, 'principal')).toBe('force')
    expect(moduleDe(f.groupes[0]!, 'poids_de_corps')).toBe('poids_de_corps')
    const corps = versEcriture(f)
    if (Array.isArray(corps)) throw new Error(corps.join(' '))
    expect(corps.series?.[0]).not.toHaveProperty('module')
  })

  it('garde deux groupes quand le même exercice sert en force puis en volume', () => {
    const base = { exercice_id: 1, lest_kg: 0, rpe: null, echec: false, type_serie: 'travail' }
    const f = depuisSeance({
      date: '2026-12-07',
      series: [
        { ...base, id: 1, reps: 3, module: 'force' },
        { ...base, id: 2, reps: 10, module: 'volume' },
      ],
    } as unknown as SeanceLue)

    expect(f.groupes.map((g) => g.module)).toEqual(['force', 'volume'])
  })

  it('une séance vide ne s’enregistre pas', () => {
    expect(versEcriture(formulaireVierge())).toEqual(['Ajoute au moins une série.'])
  })
})

describe('top set + back-off', () => {
  it('baisse de 10 % la charge totale, au pas des disques', () => {
    // Développé : 100 kg à la barre → 90 kg.
    expect(chargeBackoff('100', true, null)).toBe('90')
    // Traction : 75 kg de corps + 40 kg de lest = 115 kg → 103,5 kg, soit 28,75 kg de lest.
    expect(chargeBackoff('40', false, 75)).toBe('28.75')
    // Un petit lest peut retomber au poids du corps, jamais en dessous.
    expect(chargeBackoff('5', false, 80)).toBe('0')
  })

  it('ne devine pas la charge sans pesée ni sans charge au top set', () => {
    expect(chargeBackoff('40', false, null)).toBe('')
    expect(chargeBackoff('', true, 75)).toBe('')
  })

  it('pose une série de travail puis trois back-off', () => {
    const series = topSetEtBackoffs([{ ...ligneVide(), reps: '1', lest: '100' }], true, null)

    expect(series.map((s) => [s.typeSerie, s.reps, s.lest])).toEqual([
      ['travail', '1', '100'],
      ['backoff', '5', '90'],
      ['backoff', '5', '90'],
      ['backoff', '5', '90'],
    ])
  })

  it('fait suivre les back-off pas encore faits quand le top set change', () => {
    const series = topSetEtBackoffs([{ ...ligneVide(), reps: '3', lest: '100' }], true, null)
    series[1]!.rpe = '7'
    series[0]!.lest = '120'

    expect(ajusterBackoffs(series, true, null).map((s) => s.lest)).toEqual(['120', '90', '107.5', '107.5'])
  })
})

describe('Méthodes', () => {
  it('suit le cluster prévu jusqu’à l’enregistrement, sans le mettre sur le single', () => {
    const formulaire = depuisPrevue({
      bloc_id: 1,
      bloc_nom: 'Pic',
      rang_modele: 0,
      date: '2026-12-09',
      date_fin: null,
      titre: 'Traction 3×3 cluster + 1×1',
      type_seance: 'force',
      consigne: null,
      exercices: [
        { exercice_id: 1, series: 3, reps: 3, rpe_cible: 7, charge_kg: 30, methode: 'cluster' },
        { exercice_id: 1, series: 1, reps: 1, rpe_cible: 8, charge_kg: 37.5 },
      ],
    })
    const corps = versEcriture(formulaire)

    expect(Array.isArray(corps)).toBe(false)
    if (!Array.isArray(corps)) {
      expect(corps.series?.map((s) => s.methode)).toEqual(['cluster', 'cluster', 'cluster', undefined])
    }
  })
})

describe('prise de chaque répétition d’un cluster', () => {
  const cluster = (extra: Partial<ReturnType<typeof ligneVide>> = {}) => ({
    ...ligneVide(),
    reps: '3',
    prise: 'pronation' as const,
    ...extra,
  })
  const formulaire = (series: ReturnType<typeof cluster>[], methode: 'cluster' | null = 'cluster') => ({
    ...formulaireVierge(),
    groupes: [{ cle: 'g', exercice_id: 1, methode, series }],
  })
  const ecrites = (series: ReturnType<typeof cluster>[], methode: 'cluster' | null = 'cluster') => {
    const corps = versEcriture(formulaire(series, methode))
    if (Array.isArray(corps)) throw new Error(corps.join())
    return corps.series?.map((s) => [s.prise, s.prises])
  }

  it('part de la prise de la série, puis change une seule répétition', () => {
    const [serie] = changerPriseDeRep([cluster({ cle: 'a' })], 'a', 2, 'supination')

    expect(serie && prisesParRep(serie)).toEqual(['pronation', 'pronation', 'supination'])
  })

  it('recopie dans les clusters suivants identiques et pas encore faits, jamais dans un cluster noté', () => {
    const series = [
      cluster({ cle: 'a' }),
      cluster({ cle: 'b' }),
      cluster({ cle: 'c', rpe: '10' }),
      cluster({ cle: 'd' }),
    ]

    const apres = changerPriseDeRep(series, 'a', 2, 'supination')

    expect(apres.map((s) => s.prises?.at(-1) ?? s.prise)).toEqual([
      'supination',
      'supination',
      'pronation',
      'pronation',
    ])
  })

  it('écrit les prises mêlées, et une prise unique comme avant', () => {
    const [mele] = changerPriseDeRep([cluster({ cle: 'a' })], 'a', 2, 'supination')

    expect(ecrites([mele ?? cluster(), cluster()])).toEqual([
      [null, ['pronation', 'pronation', 'supination']],
      ['pronation', undefined],
    ])
  })

  it('suit le nombre de répétitions, et n’écrit rien hors d’un cluster', () => {
    const [mele] = changerPriseDeRep([cluster({ cle: 'a' })], 'a', 2, 'supination')
    const quatre = { ...(mele ?? cluster()), reps: '4' }

    expect(prisesParRep(quatre)).toEqual(['pronation', 'pronation', 'supination', 'supination'])
    expect(prisesParRep({ ...quatre, reps: '2' })).toEqual(['pronation', 'pronation'])
    expect(prisesParRep(cluster({ prise: null, prises: [null, 'supination', null] }))[0]).toBeNull()
    expect(ecrites([quatre], null)?.[0]?.[1]).toBeUndefined()
  })
})

describe('test 1RM', () => {
  const PALIER = {
    exercice_id: 1,
    exercice: 'Tractions',
    series: 1,
    reps: 3,
    charge_kg: 30,
    charge_externe: false,
  }
  const attendu = [
    ['montee', '3', '30'],
    ['montee', '1', '45'],
    ['travail', '1', '47.5'],
  ]
  const echauffement = [PALIER, { ...PALIER, reps: 1, charge_kg: 45 }]
  const lignes = (f: ReturnType<typeof depuisPrevue>) =>
    f.groupes[0]?.series.map((s) => [s.typeSerie, s.reps, s.lest])

  it('pré-remplit la montée et une seule tentative depuis le calendrier', () => {
    const tentative = { exercice_id: 1, series: 1, reps: 1, rpe_cible: 9, charge_kg: 47.5 }
    const f = depuisPrevue({
      bloc_id: 4,
      bloc_nom: 'Pic',
      rang_modele: 7,
      date: '2027-01-02',
      date_fin: null,
      titre: 'Test 1RM Traction',
      type_seance: 'test',
      consigne: null,
      echauffement,
      exercices: [
        tentative,
        { ...tentative, charge_kg: 50 },
        { ...tentative, exercice_id: 2, series: 3, reps: 8, charge_kg: 10 },
      ],
    })

    expect(lignes(f)).toEqual(attendu)
    expect(f.groupes.map((g) => [g.exercice_id, g.module, g.series.length])).toEqual([
      [1, 'test', 3],
      [2, 'volume', 3],
    ])
  })

  it('fait de même depuis la séance du jour', () => {
    const [p] = SEANCE_DU_JOUR.propositions
    if (!p) throw new Error('proposition absente')
    const propositions = [
      { ...p, series: 1, lest_kg: 47.5 },
      { ...p, series: 1, lest_kg: 50 },
    ]

    const f = depuisSeanceDuJour({ ...SEANCE_DU_JOUR, type_seance: 'test', echauffement, propositions })

    expect(lignes(f)).toEqual(attendu)
    expect(f.groupes).toHaveLength(1)
  })

  it('range chaque ligne selon son bloc quand deux blocs tombent le même jour', () => {
    const [p] = SEANCE_DU_JOUR.propositions
    if (!p) throw new Error('proposition absente')
    const propositions = [
      { ...p, series: 1, reps: 1 },
      { ...p, exercice_id: 2, reps: 8, type_bloc: 'volume' as const, type_seance: 'volume' as const },
    ]

    const f = depuisSeanceDuJour({ ...SEANCE_DU_JOUR, type_seance: 'force', propositions })

    expect(f.groupes.map((g) => [g.exercice_id, g.module])).toEqual([
      [p.exercice_id, 'force'],
      [2, 'volume'],
    ])
  })

  it('ne recopie pas un palier vers la tentative', () => {
    const series = [
      { ...ligneVide(), cle: 'm', typeSerie: 'montee' as const },
      { ...ligneVide(), cle: 't' },
    ]

    expect(recopier(series, 'm', 'lest', '30').map((s) => s.lest)).toEqual(['30', '0'])
  })
})
