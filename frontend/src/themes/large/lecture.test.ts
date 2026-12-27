import { describe, expect, it } from 'vitest'

import type { ObjectifLu, Proposition, SeanceEnRetard } from '../../api/types'
import {
  type Cadre,
  dansCombien,
  jourDeSeance,
  lignesDeSeance,
  lireObjectif,
  nomCourt,
  objectifEnCours,
  repartir,
  retards,
} from './lecture'

const n = (t: string) => t.replace(/[\u00a0\u202f]/g, ' ')
const p = (exercice: string, plus: Partial<Proposition> = {}) =>
  ({
    exercice_id: 1,
    exercice,
    series: 4,
    reps: 12,
    rpe_cible: 8,
    lest_kg: 0,
    charge_externe: false,
    justifications: [],
    ...plus,
  }) as unknown as Proposition

describe('lecture de l’accueil', () => {
  it('raccourcit un nom dont la charge dit déjà le lest', () => {
    expect(nomCourt('Traction lestée')).toBe('Traction')
    expect(nomCourt('Dips lestés')).toBe('Dips')
    expect(nomCourt('Développé couché haltères')).toBe('Développé couché haltères')
  })

  it('dit dans combien de temps', () => {
    expect(n(dansCombien(0.1))).toBe('dans 5 min')
    expect(n(dansCombien(0.75))).toBe('dans 45 min')
    expect(n(dansCombien(1.5))).toBe('dans 1 h 30')
    expect(n(dansCombien(6.2))).toBe('dans 6 h')
  })

  it('situe la séance par rapport à aujourd’hui', () => {
    const jeudi = new Date(2026, 11, 24, 23, 50)
    expect(n(jourDeSeance('2026-12-24', jeudi))).toBe('Jeudi 24 décembre, aujourd’hui')
    expect(n(jourDeSeance('2026-12-25', jeudi))).toBe('Vendredi 25 décembre, demain')
    expect(n(jourDeSeance('2026-12-26', jeudi))).toBe('Samedi 26 décembre, dans 2 jours')
    expect(n(jourDeSeance('2026-12-20', jeudi))).toContain('prévue il y a 4 jours')
    expect(n(jourDeSeance('2027-01-01', jeudi))).toContain('1er janvier')
    expect(jourDeSeance(null, jeudi)).toBe('Prochaine séance')
  })

  it('écrit chaque charge sans rien supposer', () => {
    const charge = (plus: Partial<Proposition>) => n(lignesDeSeance([p('Dips', plus)])[0]!.charge!)
    expect(charge({})).toBe('poids du corps')
    expect(charge({ lest_kg: null })).toBe('à choisir')
    expect(charge({ lest_kg: 20 })).toBe('+20 kg')
    expect(charge({ lest_kg: 60, charge_externe: true })).toBe('60 kg')
    expect(lignesDeSeance([])[0]!.mots).toBe('Séance prévue')
  })

  it('montre quatre exercices, puis compte le reste', () => {
    const noms = (k: number) => lignesDeSeance(Array.from({ length: k }, () => p('Dips'))).map((l) => l.mots)
    expect(noms(4)).toHaveLength(4)
    expect(noms(6)).toEqual(['Dips 4×12', 'Dips 4×12', 'Dips 4×12', '+ 3 autres'])
  })

  it('coupe un nom long quand les lettres y gagnent, et garde la charge sur la rangée du bas', () => {
    const cadre: Cadre = { hauteur: 390, largeur: 1150, corps: 252, entre: 0 }
    const long = lignesDeSeance([p('Développé couché haltères', { lest_kg: 24, charge_externe: true })])
    const rangees = repartir(long, cadre)
    expect(rangees.map((r) => r.mots)).toEqual(['Développé couché', 'haltères 4×12'])
    expect(rangees[0]!.charge).toBeUndefined()
    expect(n(rangees[1]!.charge!)).toBe('24 kg')
    const court = lignesDeSeance([p('Dips'), p('Traction')])
    expect(repartir(court, cadre)).toBe(court)
  })

  it('résume les retards', () => {
    const r = (titre: string, date: string) => ({ titre, date }) as SeanceEnRetard
    expect(retards([])).toBe('')
    expect(retards([r('Dips 5×5 +20 kg', '2026-12-01')])).toBe('Dips 5×5 +20 kg, prévue le 1er décembre')
    expect(retards([r('A', '2026-12-01'), r('B', '2026-12-05'), r('C', '2026-12-05')])).toBe(
      'A, B et 1 autre, prévues entre le 1er décembre et le 5 décembre',
    )
  })

  it('lit un objectif sans inventer de niveau', () => {
    const o = (plus: object) =>
      ({
        titre: 'Max',
        valeur_cible_kg: 45,
        charge_externe: false,
        jours_restants: 9,
        date_cible: '2027-01-02',
        progression: null,
        calcul: null,
        principal: false,
        statut: 'en_cours',
        ...plus,
      }) as unknown as ObjectifLu
    expect(lireObjectif(o({}))).toMatchObject({ jours: 'J−9', part: null, niveau: null })
    expect(lireObjectif(o({ jours_restants: 0 })).jours).toBe('Jour J')
    expect(lireObjectif(o({ jours_restants: -3 }))).toMatchObject({ jours: 'J+3', detail: 'Échéance passée' })
    const mesure = lireObjectif(o({ calcul: { niveau_kg: 39 } }))
    expect(mesure.part).toBeCloseTo(39 / 45)
    expect(n(mesure.detail)).toContain('Il te manque 6 kg.')
    expect(lireObjectif(o({ calcul: { niveau_kg: 50 } })).part).toBe(1)
    expect(lireObjectif(o({ calcul: { niveau_kg: 50 } })).detail).toContain('Ton niveau y est.')
    // « Atteinte » vient du serveur : gardée quand le niveau redescend, refusée sans max de départ.
    const progression = { e1rm_lest_kg: 39, cible_atteinte: true, depart_a_preciser: false }
    expect(lireObjectif(o({ progression })).detail).toContain('. Cible atteinte.')
    const refusee = { e1rm_lest_kg: 50, cible_atteinte: false, depart_a_preciser: true }
    expect(lireObjectif(o({ progression: refusee })).detail).toContain('. Départ à préciser.')
    const principal = o({ principal: true })
    expect(objectifEnCours([o({}), principal])).toBe(principal)
    expect(objectifEnCours([o({ principal: true, statut: 'atteint' })])).toBeUndefined()
  })
})
