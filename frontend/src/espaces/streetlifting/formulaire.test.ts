import { describe, expect, it } from 'vitest'

import type { SeanceDuJour, SeanceLue } from '../../api/types'
import {
  depuisSeance,
  depuisSeanceDuJour,
  formulaireVierge,
  ligneVide,
  moduleDe,
  recopier,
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
