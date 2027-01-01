import { describe, expect, it } from 'vitest'

import type { Exercice, SeanceDuJour } from '../../../../api/types'
import { catalogueDe } from '../../../../espaces/streetlifting/catalogue'
import {
  depuisSeanceDuJour,
  formulaireVierge,
  ligneVide,
  versEcriture,
} from '../../../../espaces/streetlifting/formulaire'
import {
  compter,
  comprendre,
  confirmer,
  cran,
  dejaEcrite,
  type Etat,
  exosDe,
  frappable,
  garderLePeint,
  lire,
  manqueDe,
  type Nombre,
  nombresDe,
  peindreHissees,
  poser,
  proposer,
  proposerRenfo,
  resteDe,
  serieAuChrono,
  toutTracer,
  unePuisLegeres,
} from './ecriture'

const exercice = (id: number, slug: string, categorie: string, plus: Partial<Exercice> = {}): Exercice => ({
  id,
  slug,
  nom: slug,
  categorie: categorie as Exercice['categorie'],
  charge_externe: false,
  ...plus,
})
const catalogue = catalogueDe([
  exercice(1, 'traction', 'principal'),
  exercice(6, 'curl', 'renfo'),
  exercice(12, 'pompes', 'poids_de_corps', { part_poids_du_corps: 0.69 }),
])
const VIDE: Etat = { formulaire: formulaireVierge(), traces: new Set(), vises: {} }
const FOIS = {
  date: '2026-12-21',
  exercice_id: 1,
  groupe: {
    cle: 'x',
    exercice_id: 1,
    series: ['8', '9'].map((rpe) => ({ ...ligneVide(), cle: rpe, reps: '3', lest: '30', rpe })),
  },
}
const premier = (etat: Etat) => exosDe(etat.formulaire, catalogue)[0]!
const lu = (etat: Etat, n: Nombre) => lire(etat, premier(etat), n, null)
const force = () => proposer(VIDE, 'force', 1, FOIS).etat

describe('Écrire une séance', () => {
  it('trace la dernière fois, sans rien enregistrer comme fait', () => {
    const etat = force()
    expect(lu(etat, 'lest')).toEqual({ texte: '30', valeur: 30, peint: false })
    expect(lu(etat, 'effort')).toEqual({ texte: '8 à 9', valeur: 8, peint: false })
    expect(etat.formulaire.groupes[0]!.series.map((s) => s.rpe)).toEqual(['', ''])
    expect(compter(etat, exosDe(etat.formulaire, catalogue), 75).series).toBe(0)
    expect(resteDe(etat, [premier(etat)])).toHaveLength(1)
  })

  it('un maintien se dit en secondes : proposé, puis peint par le chrono, série après série', () => {
    const maintien = {
      exercice_id: 1,
      exercice: 'traction',
      series: 2,
      reps: 1,
      methode: 'maintien' as const,
      duree_s: 20,
      rpe_cible: 8,
      lest_kg: 15,
      justifications: [],
    }
    const e = toutTracer(
      depuisSeanceDuJour({ nom: 'A', bloc: null, poids: null, propositions: [maintien] } as SeanceDuJour),
    )
    const exo = premier(e)
    expect(nombresDe(exo, null)).toEqual(['lest', 'series', 'duree', 'effort'])
    expect(lu(e, 'duree')).toEqual({ texte: '20', valeur: 20, peint: false })

    const une = serieAuChrono(e, exo, null)!
    const apres = poser(confirmer(e, exo, 'lest', null), exo, 'duree', '17', une.cle, 75)
    expect(lu(apres, 'duree').texte).toBe('17 à 20')
    expect(serieAuChrono(apres, premier(apres), null)?.cle).not.toBe(une.cle)
    // Une série, sans répétition ni kilo hissé.
    const fait = poser(apres, premier(apres), 'effort', '9', null, 75)
    expect(compter(fait, [premier(fait)], 75)).toEqual({ series: 2, reps: 0, kilos: 0, sansPoids: false })
    expect(comprendre('duree', '0')).toBeNull()
    expect(comprendre('duree', '601')).toBeNull()
    const vide = poser(fait, premier(fait), 'duree', '', null, 75)
    expect(manqueDe(vide, [premier(vide)])).toMatchObject({ nombre: 'duree', serie: null })
  })

  it('l’échauffement ne compte ni dans les séries ni dans les kilos', () => {
    let e = confirmer(force(), premier(force()), 'lest', null)
    for (const n of ['series', 'reps', 'effort'] as const) e = confirmer(e, premier(e), n, null)
    const avant = compter(e, [premier(e)], 75)
    expect(avant.series).toBeGreaterThan(0)
    const g = e.formulaire.groupes[0]!
    const montee = { ...g.series[0]!, cle: 'echauffement', typeSerie: 'montee' as const }
    const f = { ...e.formulaire, groupes: [{ ...g, series: [montee, ...g.series] }] }
    const avec = { ...e, formulaire: f }
    expect(compter(avec, [premier(avec)], 75)).toEqual(avant)
  })

  it('sans dernière fois, ne devine rien', () => {
    const { etat } = proposer(VIDE, 'force', 1, null)
    for (const n of ['lest', 'series', 'reps', 'effort'] as const) expect(lu(etat, n).texte).toBe('?')
    expect(manqueDe(etat, [premier(etat)])).toMatchObject({ nombre: 'lest', serie: null })
  })

  it('dire l’effort dit que tout le reste est fait', () => {
    const e = force()
    const fait = poser(e, premier(e), 'effort', '9', null, 75)
    expect(lu(fait, 'lest').peint && lu(fait, 'series').peint && lu(fait, 'reps').peint).toBe(true)
    expect(compter(fait, [premier(fait)], 75)).toEqual({ series: 2, reps: 6, kilos: 630, sansPoids: false })
  })

  it('confirmer garde la proposition et prend l’effort visé', () => {
    const e = force()
    const lest = confirmer(e, premier(e), 'lest', null)
    expect(lu(lest, 'lest').peint).toBe(true)
    expect(lu(lest, 'reps').peint).toBe(false)
    const tout = confirmer(lest, premier(lest), 'effort', null)
    expect(tout.formulaire.groupes[0]!.series.map((s) => s.rpe)).toEqual(['8', '9'])
  })

  it('une série de plus recopie, un cran garde les écarts', () => {
    const e = force()
    const quatre = poser(e, premier(e), 'series', '4', null, 75)
    expect(quatre.formulaire.groupes[0]!.series).toHaveLength(4)
    const seule = quatre.formulaire.groupes[0]!.series[2]!.cle
    const une = poser(quatre, premier(quatre), 'reps', '5', seule, 75)
    expect(lu(une, 'reps').texte).toBe('3 à 5')
    expect(lu(cran(une, premier(une), 'reps', 1, null, 75), 'reps').texte).toBe('4 à 6')
  })

  it('comprend une frappe pas finie', () => {
    expect(comprendre('lest', '12,5')).toBe('12.5')
    expect(comprendre('effort', '1')).toBeNull()
    expect(comprendre('effort', '7,5')).toBe('7.5')
    expect(comprendre('series', '99')).toBe('20')
    expect(frappable('reps', '1a')).toBe(false)
  })

  it('une lourde, trois légères : leur charge suit la première', () => {
    const e = force()
    const top = unePuisLegeres(e, premier(e), 75)
    const apres = poser(top, premier(top), 'lest', '20', null, 75)
    expect(apres.formulaire.groupes[0]!.series.map((s) => s.lest)).toEqual(['20', '10', '10', '10'])
    expect(resteDe(apres, [premier(apres)])[0]!.series).toHaveLength(4)
  })

  it('n’écrit que ce qui est peint quand on dit non', () => {
    const e = force()
    const seule = e.formulaire.groupes[0]!.series[0]!.cle
    let faite = poser(e, premier(e), 'effort', '8', seule, 75)
    faite = proposerRenfo(faite, 6, { date: '2026-12-01', series: 3 }).etat
    const garde = garderLePeint(faite, resteDe(faite, exosDe(faite.formulaire, catalogue)))
    expect(versEcriture(garde.formulaire)).toMatchObject({
      series: [{ reps: 3, lest_kg: 30, rpe: 8 }],
      renfo: [],
    })
  })

  it('compte la part du poids du corps, et le dit quand il manque', () => {
    const { etat } = proposer(VIDE, 'poids_de_corps', 12, null)
    const deux = poser(etat, premier(etat), 'series', '2', null, 100)
    const fait = poser(deux, premier(deux), 'reps', '10', null, 100)
    expect(compter(fait, [premier(fait)], 100).kilos).toBe(1380)
    expect(compter(fait, [premier(fait)], null)).toMatchObject({ kilos: 0, sansPoids: true })
  })

  it('les séries hissées pendant la séance du jour arrivent peintes', () => {
    const seance = {
      nom: 'Traction 2×5',
      type_seance: 'force',
      bloc: { id: 1, type: 'force', rang_modele: 0 },
      propositions: [
        { exercice_id: 1, series: 2, reps: 5, lest_kg: 10, rpe_cible: 8, charge_externe: false },
      ],
    } as unknown as SeanceDuJour
    const etat = peindreHissees(toutTracer(depuisSeanceDuJour(seance)), seance, new Set(['0-1-0']))
    expect(compter(etat, [premier(etat)], 75)).toMatchObject({ series: 1, reps: 5 })
    expect(lu(etat, 'effort')).toEqual({ texte: '8', valeur: 8, peint: false })
  })

  it('une séance enregistrée est entièrement peinte', () => {
    const { formulaire } = force()
    const etat = dejaEcrite(formulaire)
    expect(resteDe(etat, [premier(etat)])).toEqual([])
  })
})
