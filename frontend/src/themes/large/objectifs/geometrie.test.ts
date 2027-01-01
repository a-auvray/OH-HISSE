import { describe, expect, it } from 'vitest'

import type { ObjectifLu } from '../../../api/types'
import type { SeancePlacee } from '../../../espaces/streetlifting/etatDesSeances'
import { ecran, lampe, niveauActuel, plaques, poserSeances, reperes } from './geometrie'

const CADRE = { haut: 100, fond: 700, ecart: 60 }
const E = ecran(1920, 940)

const objectif = (extra: object = {}) =>
  ({
    valeur_cible_kg: 45,
    depart_kg: 40,
    progression: { e1rm_lest_kg: 37.3, le: '2026-12-11', pourcentage: 0, depart_kg: 40 },
    revision: { cible_kg: 40 },
    calcul: { niveau_kg: 39 },
    ...extra,
  }) as unknown as ObjectifLu

describe('repères de la corde', () => {
  it('réunit départ, max estimé, niveau du jour et objectif conseillé', () => {
    expect(reperes(objectif()).map((r) => r.valeur)).toEqual([40, 37.3, 39, 40])
    expect(niveauActuel(objectif())).toBe(39)
  })

  it('n’invente rien quand rien n’est mesuré', () => {
    const vide = objectif({ depart_kg: null, progression: null, revision: null, calcul: null })
    expect(reperes(vide)).toEqual([])
    expect(niveauActuel(vide)).toBeNull()
  })

  it('tait un départ estimé qui dépasse déjà la cible', () => {
    const o = objectif({
      depart_kg: null,
      progression: {
        e1rm_lest_kg: 50,
        le: '2026-12-11',
        pourcentage: 0,
        depart_kg: 48,
        depart_a_preciser: true,
      },
      revision: null,
      calcul: null,
    })
    expect(reperes(o).map((r) => r.quoi)).toEqual(['max estimé le 11 déc.'])
  })
})

describe('plaques', () => {
  it('réunit deux chiffres égaux et descend du plus petit à la cible', () => {
    const p = plaques(reperes(objectif()), 45, CADRE)
    expect(p.map((x) => x.valeur)).toEqual([37.3, 39, 40])
    expect(p[2]!.quoi).toBe('ton départ et objectif conseillé')
    expect(p[0]!.y).toBeLessThan(p[1]!.y)
    expect(p[2]!.y).toBeLessThan(700)
  })

  it('écarte les textes voisins sans déplacer les plaques', () => {
    const p = plaques(
      [
        { valeur: 44, quoi: 'a' },
        { valeur: 44.2, quoi: 'b' },
      ],
      45,
      CADRE,
    )
    expect(p[1]!.yTexte - p[0]!.yTexte).toBeGreaterThanOrEqual(60)
    expect(p[1]!.y - p[0]!.y).toBeLessThan(30)
  })

  it('ne fait pas monter un texte dans la rangée du haut', () => {
    const p = plaques(
      [35, 35.1, 37.3, 40].map((valeur) => ({ valeur, quoi: `${valeur}` })),
      45,
      CADRE,
    )
    expect(p[0]!.yTexte).toBeGreaterThanOrEqual(CADRE.haut)
    expect(p.every((x, i) => i === 0 || x.yTexte - p[i - 1]!.yTexte >= CADRE.ecart)).toBe(true)
  })

  it('met plus bas que la lampe ce qui dépasse la cible', () => {
    expect(plaques([{ valeur: 47, quoi: 'a' }], 45, CADRE)[0]!.y).toBeGreaterThan(700)
  })
})

const seance = (date: string | null, x = 0, extra: object = {}): SeancePlacee => ({
  rang: 0,
  titre: 'Traction 3×5',
  type: 'force',
  etat: 'prevue',
  date,
  x,
  pile: 0,
  ...extra,
})
const bloc = (seances: SeancePlacee[]) => [{ id: 1, nom: 'Force', seances }]

describe('drisse des séances', () => {
  const xl = lampe(E)[0]

  it('amène la séance du jour J sous la lampe', () => {
    const { pavillons, xAujourdhui } = poserSeances(
      bloc([seance('2026-12-08'), seance('2027-01-02')]),
      '2027-01-02',
      '2026-12-24',
      E,
    )
    expect(pavillons[1]!.px).toBeCloseTo(xl)
    expect(xAujourdhui).toBeGreaterThan(pavillons[0]!.px)
    expect(xAujourdhui).toBeLessThan(xl)
  })

  it('garde lisible un programme qui s’arrête bien avant l’objectif', () => {
    const { pavillons } = poserSeances(
      bloc([seance('2026-12-08'), seance('2026-12-20')]),
      '2027-12-08',
      '2026-12-24',
      E,
    )
    expect(pavillons[1]!.px - pavillons[0]!.px).toBeGreaterThan(600)
  })

  it('ne cache pas deux séances du même jour, ni ne sort de l’écran', () => {
    const { pavillons } = poserSeances(
      bloc([seance('2026-12-20'), seance('2026-12-20'), seance('2027-01-02'), seance('2027-02-05')]),
      '2027-01-02',
      '2026-12-24',
      E,
    )
    expect(Math.abs(pavillons[1]!.px - pavillons[0]!.px)).toBeGreaterThan(26)
    for (const p of pavillons) expect(p.px).toBeLessThan(1920)
  })

  it('range un programme sans dates à intervalles réguliers, sans repère du jour', () => {
    const { pavillons, xAujourdhui } = poserSeances(
      bloc([seance(null, 0), seance(null, 0.5), seance(null, 1)]),
      '2027-01-02',
      '2026-12-24',
      E,
    )
    expect(pavillons[1]!.px - pavillons[0]!.px).toBeCloseTo(pavillons[2]!.px - pavillons[1]!.px)
    expect(xAujourdhui).toBeNull()
  })
})
