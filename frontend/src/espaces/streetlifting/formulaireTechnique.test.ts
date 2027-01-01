import { describe, expect, it } from 'vitest'

import type { SeanceDuJour, SeanceEcrite, SeanceLue } from '../../api/types'
import { dAvant, derniereFois } from './dernieres'
import { attendueDe, garder, oublier, relire } from './brouillon'
import { depuisSeance, depuisSeanceDuJour, estUnTopSet, topSetEtBackoffs, versEcriture } from './formulaire'
import { changerMethode, noterMenton } from './gestes'

const P = { exercice_id: 1, exercice: 'Tractions', rpe_cible: 8, lest_kg: 15, justifications: [] }
const PALIER = { exercice_id: 1, exercice: 'Tractions', charge_externe: false, series: 1 }
const SEANCE: SeanceDuJour = {
  bloc: { id: 4, nom: 'Calage', type: 'force', numero: 1, total: 2, rang_modele: 0 },
  nom: 'Maison',
  type_seance: 'volume',
  poids: { kg: 75, a_jour: true },
  echauffement: [
    { ...PALIER, exercice_id: 20, exercice: 'Scap pulls', series: 2, reps: 8, charge_kg: null, renfo: true },
    { ...PALIER, exercice_id: 2, exercice: 'Dips', reps: 8, charge_kg: 0 },
    { ...PALIER, series: 2, reps: 3, charge_kg: 0 },
  ],
  propositions: [
    { ...P, series: 1, reps: 1, methode: 'maintien', duree_s: 20, prise: 'pronation', repos_s: 240 },
    { ...P, series: 1, reps: 1, methode: 'maintien', duree_s: 20, prise: 'supination', repos_s: 240 },
    { ...P, series: 2, reps: 5, methode: 'pause', pause_s: 2, prise: 'supination' },
  ],
}
const ecrite = (e: SeanceEcrite | string[]): SeanceEcrite => {
  if (Array.isArray(e)) throw new Error(e.join())
  return e
}
/** Ce que le serveur rend de ce qu'on lui a écrit. */
const relue = (e: SeanceEcrite): SeanceLue =>
  ({
    ...e,
    id: 1,
    records: [],
    renfo: [],
    series: (e.series ?? []).map((s, i) => ({ ...s, id: i, ordre: i })),
  }) as unknown as SeanceLue

describe('La séance du jour, avec ses maintiens', () => {
  const f = depuisSeanceDuJour(SEANCE)

  it('pré-remplit la prise, les secondes, la pause et le repos', () => {
    const [dips, pronation, supination, pauses] = f.groupes
    expect(dips).toMatchObject({ exercice_id: 2, series: [{ typeSerie: 'montee', reps: '8', lest: '0' }] })
    expect(pronation).toMatchObject({ methode: 'maintien', repos: 240, module: 'volume' })
    // L'échauffement se place une fois, devant les premières séries de l'exercice.
    expect(pronation!.series.map((s) => [s.typeSerie, s.reps, s.duree, s.prise])).toEqual([
      ['montee', '3', undefined, null],
      ['montee', '3', undefined, null],
      ['travail', '1', '20', 'pronation'],
    ])
    expect(supination!.series).toHaveLength(1)
    expect(pauses).toMatchObject({ pause: 2, methode: 'pause' })
  })

  it('n’écrit pas d’isolation d’échauffement à remplir', () => {
    expect(f.groupes.some((g) => g.exercice_id === 20)).toBe(false)
  })

  it('le type de la séance l’emporte sur celui du bloc, qui sert à défaut', () => {
    const modules = (type_seance: 'volume' | 'force' | undefined, type: 'volume' | 'force') =>
      depuisSeanceDuJour({
        ...SEANCE,
        type_seance,
        bloc: { ...SEANCE.bloc!, type },
        propositions: SEANCE.propositions
          .slice(0, 1)
          .map((p) => ({ ...p, type_seance: undefined, type_bloc: type })),
      })
        .groupes.map((g) => g.module)
        .filter(Boolean)
    expect(modules('volume', 'force')).toEqual(['volume'])
    expect(modules('force', 'volume')).toEqual(['force'])
    expect(modules(undefined, 'volume')).toEqual(['volume'])
  })

  it('un maintien ou une demi-traction d’une séance de test n’est pas une tentative', () => {
    const test = depuisSeanceDuJour({ ...SEANCE, type_seance: 'test' })
    expect(test.groupes.map((g) => g.module)).toEqual([undefined, 'force', 'force', 'force'])
  })

  it('s’enregistre en secondes, et se rouvre à l’identique', () => {
    const corps = ecrite(versEcriture(f))
    expect(corps.series!.map((s) => [s.reps, s.methode, s.duree_s, s.duree_prevue_s, s.pause_s])).toEqual([
      [8, undefined, undefined, undefined, undefined],
      [3, undefined, undefined, undefined, undefined],
      [3, undefined, undefined, undefined, undefined],
      [0, 'maintien', 20, 20, undefined],
      [0, 'maintien', 20, 20, undefined],
      [5, 'pause', undefined, undefined, 2],
      [5, 'pause', undefined, undefined, 2],
    ])
    const rouverte = depuisSeance(relue(corps))
    expect(ecrite(versEcriture(rouverte)).series).toEqual(corps.series)
    // Ses échauffements n'ont pas coupé l'exercice en deux. Deux prises d'un même maintien se suivent.
    expect(rouverte.groupes.map((g) => [g.methode, g.series.length])).toEqual([
      [null, 1],
      ['maintien', 4],
      ['pause', 2],
    ])
  })
})

describe('Changer de méthode et noter le menton', () => {
  const groupe = () => depuisSeanceDuJour(SEANCE).groupes[3]!

  it('un maintien demande ses secondes', () => {
    const tenu = changerMethode(groupe(), 'maintien')
    expect(tenu.series.map((s) => s.duree)).toEqual(['', ''])
    const f = { ...depuisSeanceDuJour(SEANCE), groupes: [tenu] }
    expect(versEcriture(f)).toEqual([
      'Exercice 1, série 1 : secondes tenues manquantes.',
      'Exercice 1, série 2 : secondes tenues manquantes.',
    ])
  })

  it('en sortir ramène aux répétitions, et quitter « pause » enlève la pause', () => {
    const tenu = changerMethode(groupe(), 'maintien')
    expect(tenu.pause).toBeNull()
    const revenu = changerMethode(tenu, null)
    expect(revenu.series.filter((s) => s.typeSerie !== 'montee').every((s) => s.duree === undefined)).toBe(
      true,
    )
    const f = { ...depuisSeanceDuJour(SEANCE), groupes: [revenu] }
    expect(ecrite(versEcriture(f)).series!.every((s) => s.pause_s == null && s.duree_s == null)).toBe(true)
  })

  it('une série lourde et des légères se montent derrière l’échauffement', () => {
    const avec = depuisSeanceDuJour(SEANCE).groupes.find((g) =>
      g.series.some((s) => s.typeSerie === 'montee'),
    )!
    const montees = avec.series.filter((s) => s.typeSerie === 'montee')
    const series = topSetEtBackoffs(avec.series, false, 75)
    expect(series.slice(0, montees.length)).toEqual(montees)
    expect(series[montees.length]!.typeSerie).toBe('travail')
    expect(series.slice(montees.length + 1).every((s) => s.typeSerie === 'backoff')).toBe(true)
    expect(estUnTopSet(series)).toBe(true)
  })

  it('note une série ou toutes, et le même mot efface', () => {
    const g = groupe()
    const toutes = noterMenton(g, null, 'oui')
    expect(toutes.series.map((s) => s.menton)).toEqual(['oui', 'oui'])
    const une = noterMenton(toutes, g.series[1]!.cle, 'non')
    expect(une.series.map((s) => s.menton)).toEqual(['oui', 'non'])
    expect(noterMenton(noterMenton(une, null, 'non'), null, 'non').series.map((s) => s.menton)).toEqual([
      null,
      null,
    ])
  })

  it('n’envoie pas un menton noté avant de passer en demi-tractions', () => {
    const g = changerMethode(noterMenton(groupe(), null, 'oui'), 'partielle_haute')
    const corps = ecrite(versEcriture({ ...depuisSeanceDuJour(SEANCE), groupes: [g] }))
    expect(corps.series!.every((s) => s.menton === undefined)).toBe(true)
  })
})

it('la dernière fois d’un maintien est un maintien, celle du travail du travail', () => {
  const faite = relue(ecrite(versEcriture(depuisSeanceDuJour(SEANCE))))
  const avant = dAvant([faite], '2099-01-01')
  const fois = (methode?: 'maintien') => derniereFois(avant, 'volume', () => 'principal', 1, methode)
  expect(fois()?.groupe.methode).toBe('pause')
  expect(fois('maintien')?.groupe.methode).toBe('maintien')
  expect(derniereFois(avant, 'volume', () => 'principal', 2)).toBeNull() // un échauffement seul
})

it('le brouillon revient pour la même séance, pas pour une autre', () => {
  const formulaire = depuisSeanceDuJour(SEANCE)
  garder({ formulaire, traces: new Set(), vises: {} })
  expect(relire(null)?.formulaire.groupes).toHaveLength(formulaire.groupes.length)
  expect(relire(attendueDe({ seanceDuJour: SEANCE }))).not.toBeNull()
  expect(
    relire(attendueDe({ seanceDuJour: { ...SEANCE, bloc: { ...SEANCE.bloc!, rang_modele: 1 } } })),
  ).toBeNull()
  oublier()
  expect(relire(null)).toBeNull()
})
