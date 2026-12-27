import { describe, expect, it } from 'vitest'

import type { PeriodeColoree } from '../../../../api/types'
import { grilleDuMois } from '../../../../espaces/streetlifting/chronologie'
import { parDate } from '../../../../espaces/streetlifting/useCalendrier'
import { eclatA } from './useEclat'
import {
  dansCombien,
  type Demande,
  disposer,
  ecrire,
  ecrireSerre,
  exercicesSeuls,
  type Inscrite,
  joursLibres,
  type Largeur,
} from './mise'
import { chargeEnMots, lotsDe } from './series'

/** Des lettres toutes de la même largeur : 8 en grand, 7 en étroit. */
const LETTRES = { large: 8, etroit: 7, petit: 6, periode: 8, periodeEtroite: 6 }
const largeur: Largeur = (texte, corps) => texte.length * LETTRES[corps]

const JOUR = '2026-12-24'
const GRILLE = grilleDuMois(2026, 11)
const inscrite = (date: string, titre: string, rang = 0): Inscrite => ({
  cle: `${date}-${rang}`,
  date,
  titre,
  type: 'force',
  etat: 'prevue',
})
const periode = (id: number, debut: string, fin: string, libelle: string): PeriodeColoree => ({
  id,
  debut,
  fin,
  libelle,
  couleur: 'ocre',
})
const demande = (d: Partial<Demande> & { seances?: Inscrite[] } = {}): Demande => ({
  grille: GRILLE,
  jour: JOUR,
  inscrites: parDate(d.seances ?? []),
  prochaine: null,
  periodes: [],
  ouverte: -1,
  l: 1920,
  h: 560,
  u: 1,
  largeur,
  ...d,
})

describe('Écrire un nom de séance', () => {
  it('en grand s’il tient, à la ligne entre deux exercices sinon, jamais coupé', () => {
    expect(ecrire('Traction 3×5', 160, 20, largeur)).toEqual({ corps: 'large', lignes: ['Traction 3×5'] })
    expect(ecrire('Traction 3×3 + Dips 5×5', 160, 20, largeur)).toEqual({
      corps: 'etroit',
      lignes: ['Traction 3×3', '+ Dips 5×5'],
    })
    const long = ecrire('Développé couché haltères 4×8', 130, 20, largeur)
    expect(long.lignes.join(' ')).toBe('Développé couché haltères 4×8')
    expect(long.lignes.length).toBeGreaterThan(1)
  })

  it('dans une semaine repliée, se résume aux exercices quand il ne tient pas', () => {
    const titre = 'Traction 3×3 cluster + Dips 5×5'
    expect(ecrireSerre(titre, 300, 20, largeur)).toBe(titre)
    expect(ecrireSerre(titre, 130, 20, largeur)).toBe('Traction + Dips')
    expect(ecrireSerre('Développé couché 1×3 + Dips 5×5', 130, 20, largeur)).toBe('Développé + Dips')
    expect(exercicesSeuls('Test 1RM Traction')).toBe('Test 1RM Traction')
  })
})

describe('La mise en page du mois', () => {
  it('remplit la hauteur sans déborder, et donne plus de place à cette semaine', () => {
    const { semaines, total } = disposer(demande())
    expect(total).toBe(560)
    expect(semaines.reduce((t, s) => t + s.hauteur, 0)).toBeCloseTo(560, 0)
    const [normale, ici] = [semaines[0]!, semaines.find((s) => s.jours.includes(JOUR))!]
    expect(ici.hauteur).toBeGreaterThan(normale.hauteur)
  })

  it('serre d’abord la semaine la plus chargée, et ne laisse rien se recouvrir', () => {
    const seances = [0, 1, 2, 3].map((r) => inscrite('2026-12-15', 'Traction 3×3 + Dips 5×5', r))
    const { semaines, total } = disposer(demande({ seances, h: 440 }))
    expect(semaines.map((s) => s.mode)).toEqual(['grande', 'grande', 'serree', 'grande', 'grande'])
    expect(total).toBeCloseTo(440, 0)
  })

  it('écrit en grand quand il y a la place, et baisse tout le mois d’un cran avant de serrer', () => {
    const jour = (n: number) => [0, 1].slice(0, n).map((r) => inscrite('2026-12-15', 'Dips 5×5', r))
    const cran = (h: number, n: number) => {
      const seances = [...jour(n), inscrite('2026-12-02', 'Dips 5×5')]
      const { semaines, ecritures } = disposer(demande({ seances, h }))
      expect(semaines.every((s) => s.mode === 'grande')).toBe(true)
      return [...ecritures.values()].map((e) => e.cran)
    }
    expect(cran(640, 2)).toEqual([1, 1, 1])
    expect(new Set(cran(364, 2)).size).toBe(1)
    expect(cran(364, 2)[0]).toBeLessThan(1)
  })

  it('une séance abandonnée s’écrit plus petit que les autres', () => {
    const a: Inscrite = { ...inscrite('2026-12-15', 'Dips 5×5'), etat: 'abandonnee' }
    const { ecritures } = disposer(demande({ seances: [a, inscrite('2026-12-16', 'Dips 5×5')] }))
    expect(ecritures.get(a.cle)!.cran).toBeCloseTo(0.8)
  })

  it('une fiche s’ouvre dans sa semaine et replie les autres, dans la même hauteur', () => {
    const { semaines, total } = disposer(
      demande({ seances: [inscrite('2026-12-15', 'Dips 5×5')], ouverte: 2 }),
    )
    expect(semaines.map((s) => s.mode)).toEqual(['repliee', 'repliee', 'grande', 'repliee', 'repliee'])
    expect(total).toBeCloseTo(560, 0)
    expect(semaines[2]!.hauteur - semaines[2]!.bande).toBeGreaterThan(200)
  })

  it('défile plutôt que d’écraser la fiche dans une fenêtre trop basse', () => {
    const { semaines, total } = disposer(demande({ ouverte: 2, h: 200 }))
    expect(total).toBeGreaterThan(200)
    expect(semaines[2]!.hauteur - semaines[2]!.bande).toBeGreaterThanOrEqual(180)
  })
})

describe('Le nom d’une période', () => {
  const nommees = (p: PeriodeColoree) =>
    disposer(demande({ periodes: [p] })).semaines.map((s) =>
      s.rubans.map((r) => (r.nomme ? 'nom' : '-')).join(),
    )

  it('s’écrit une fois, dès la première semaine s’il y tient', () => {
    expect(nommees(periode(1, '2026-12-12', '2026-12-20', 'Pologne : pas de salle'))).toEqual([
      '',
      'nom',
      '-',
      '',
      '',
    ])
  })

  it('attend la semaine où il a la place si la première est trop courte', () => {
    expect(
      nommees(
        periode(1, '2026-12-13', '2026-12-22', 'Un très long séjour, sans salle ni barre, à la montagne'),
      ),
    ).toEqual(['', '-', 'nom', '-', ''])
  })
})

describe('Les jours', () => {
  it('se comptent depuis aujourd’hui, même au changement d’heure', () => {
    expect(dansCombien(JOUR, JOUR)).toBe('aujourd’hui')
    expect(dansCombien(JOUR, '2026-12-25')).toBe('demain')
    expect(dansCombien('2026-03-27', '2026-03-30')).toBe('dans 3 jours')
  })

  it('libres : sans séance, sauf celui qu’elle quitte ; hors du mois lu, on n’invente pas', () => {
    const lu = { debut: '2026-11-30', fin: '2027-01-03' }
    const pris = parDate<Inscrite>([
      inscrite('2026-12-25', 'Dips'),
      { ...inscrite('2026-12-26', 'X'), etat: 'abandonnee' },
    ])
    expect(joursLibres(JOUR, pris, '2026-12-28', lu)).toEqual([
      '2026-12-24',
      '2026-12-26',
      '2026-12-27',
      '2026-12-29',
    ])
    expect(joursLibres(JOUR, pris, '2026-10-07', { debut: '2026-09-28', fin: '2026-11-01' })).toEqual([
      '2026-12-24',
    ])
  })
})

describe('Les séries en lignes', () => {
  const serie = (id: number, plus: object = {}) =>
    ({
      id,
      exercice_id: 1,
      ordre: id,
      reps: 5,
      lest_kg: 20,
      rpe: null,
      echec: false,
      prise: null,
      ...plus,
    }) as never

  it('regroupe les séries pareilles et garde chaque effort', () => {
    const lots = lotsDe([serie(1, { rpe: 7.5 }), serie(2, { rpe: 8 }), serie(3, { reps: 3 })], () => false)
    expect(lots.map((l) => [l.fois, l.nomme, l.details.join()])).toEqual([
      ['2×5', true, 'effort 7,5 · 8'],
      ['1×3', false, ''],
    ])
  })

  it('dit ce qui était prévu, seulement quand ça diffère', () => {
    const [egal, autre] = lotsDe(
      [serie(1, { reps_prevues: 5, lest_prevu_kg: 20 }), serie(2, { reps_prevues: 6, lest_prevu_kg: 22.5 })],
      () => false,
    )
    expect(egal!.details).toEqual(['comme prévu'])
    expect(autre!.details).toEqual(['prévu 6 × +22,5 kg'])
  })

  it('écrit les charges en mots', () => {
    expect([
      chargeEnMots(0, false),
      chargeEnMots(22.5, false),
      chargeEnMots(85, true),
      chargeEnMots(null, true),
    ]).toEqual(['sans lest', '+22,5 kg', '85 kg', ''])
  })
})

describe('L’éclat du fanal', () => {
  it('est plein la nuit, discret à midi', () => {
    const a = (h: number) => eclatA(new Date(2026, 11, 24, h).getTime())
    expect(a(23)).toBeGreaterThan(0.95)
    expect(a(13)).toBeLessThan(0.5)
    expect(a(3)).toBeGreaterThan(0.95)
  })
})
