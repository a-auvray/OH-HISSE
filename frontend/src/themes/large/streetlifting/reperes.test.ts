import { describe, expect, it } from 'vitest'

import type { ObjectifLu, PointEvolution } from '../../../api/types'
import { entreDeux, repartir } from './souplesse'
import {
  etiqueterDates,
  etiqueterValeurs,
  objectifDe,
  placerCaps,
  reperesDe,
  seTouchent,
  tracer,
} from './reperes'

const cadre = { largeur: 1300, hauteur: 480, u: 1 }
const seance = (date: string, e1rm: number | null) =>
  ({ seance_id: 1, date, e1rm_lest_kg: e1rm, charge_max_kg: 30, natures: [] }) as unknown as PointEvolution
const point = (date: string, valeur: number) => ({ date, valeur, seances: 1 })
const objectif = (o: Partial<ObjectifLu> = {}) =>
  ({
    exercice_id: 1,
    statut: 'en_cours',
    principal: true,
    valeur_cible_kg: 45,
    date_cible: '2027-01-02',
    ...o,
  }) as ObjectifLu
const jours = (n: number) =>
  Array.from({ length: n }, (_, i) =>
    point(
      new Date(Date.UTC(2026, 0, 1 + i * 4, 12)).toISOString().slice(0, 10),
      30 + Math.sin(i) * 3 + i * 0.2,
    ),
  )
const poser = (points: ReturnType<typeof jours>, but: ObjectifLu | null = null, barres = false) =>
  tracer({
    reperes: reperesDe(points, [], 'e1rm_lest_kg', true, but),
    cadre,
    barres,
    conseilKg: null,
    bandes: [],
    periodes: [],
  })

describe('Repères de la planche', () => {
  it('garde lisibles les séances sans max, sans les mettre sur la corde', () => {
    const brut = [seance('2026-12-01', 43.8), seance('2026-12-07', null), seance('2026-12-11', 37.3)]
    const r = reperesDe(
      [point('2026-12-01', 43.8), point('2026-12-11', 37.3)],
      brut,
      'e1rm_lest_kg',
      true,
      null,
    )
    expect(r.map((x) => x.genre)).toEqual(['point', 'sans-mesure', 'point'])
    expect(r[1]?.valeur).toBeNull()
  })

  it('prend l’objectif principal en cours de cet exercice, et aucun autre', () => {
    const autre = objectif({ principal: false, date_cible: '2026-12-30' })
    expect(objectifDe([autre, objectif()], 1)?.principal).toBe(true)
    expect(objectifDe([objectif({ statut: 'atteint' })], 1)).toBeNull()
    expect(objectifDe([objectif()], 2)).toBeNull()
  })

  it('passe exactement par chaque mesure, sans jamais dépasser leurs valeurs', () => {
    const t = poser(jours(8))
    for (const m of t.marques)
      expect(t.corde.some(([x, y]) => Math.hypot(x - m.x, y - m.y!) < 0.01)).toBe(true)
    const ys = t.marques.map((m) => m.y!)
    expect(Math.min(...t.corde.map(([, y]) => y))).toBeGreaterThanOrEqual(Math.min(...ys) - 0.01)
    expect(Math.max(...t.corde.map(([, y]) => y))).toBeLessThanOrEqual(Math.max(...ys) + 0.01)
  })

  it('affine la corde et ses anneaux quand les séances sont nombreuses', () => {
    const peu = poser(jours(4))
    const beaucoup = poser(jours(70))
    expect(beaucoup.epaisseur).toBeLessThan(peu.epaisseur)
    expect(beaucoup.anneau).toBeLessThan(peu.anneau)
  })

  it('laisse pendre la charge quand il n’y a qu’une mesure : pas de tendance inventée', () => {
    const t = poser([point('2026-12-11', 95.6)])
    expect(t.corde).toHaveLength(2)
    expect(t.corde[0]![0]).toBe(t.corde[1]![0])
    expect(t.bas).toBeGreaterThan(t.marques[0]!.y!)
  })

  it('coupe l’axe, et le montre, quand l’échéance est trop loin', () => {
    expect(poser(jours(5), objectif({ date_cible: '2026-01-25' })).coupure).toBeNull()
    const loin = poser(jours(5), objectif({ date_cible: '2027-01-02' }))
    expect(loin.coupure).not.toBeNull()
    // Le passé garde les trois quarts de la largeur.
    expect(loin.marques[4]!.x).toBeGreaterThan(cadre.largeur * 0.65)
  })

  it('compte les barres depuis zéro', () => {
    const t = poser([point('2026-12-07', 5000), point('2026-12-14', 0)], null, true)
    expect(t.marques[1]!.y).toBe(t.bas)
    expect(t.graduees[0]?.valeur).toBe(0)
  })

  it('n’écrit jamais deux étiquettes l’une sur l’autre, même avec 70 séances', () => {
    for (const n of [2, 5, 12, 14, 30, 70]) {
      const t = poser(jours(n))
      const valeurs = etiqueterValeurs(t, 36, [], false)
      const boites = valeurs.map((v) => ({
        x: v.x - v.texte.length * 8,
        y: v.y - 28,
        l: v.texte.length * 16,
        h: 30,
      }))
      boites.forEach((a, i) => boites.slice(i + 1).forEach((b) => expect(seTouchent(a, b, 0)).toBe(false)))
      expect(valeurs.length).toBeGreaterThan(0)
      const dates = etiqueterDates(t, 17, cadre.largeur)
        .map((d) => d.x)
        .toSorted((a, b) => a - b)
      dates.slice(1).forEach((x, i) => expect(x - dates[i]!).toBeGreaterThan(50))
    }
  })
})

describe('Le cap et l’objectif conseillé', () => {
  it('se lisent hors de la corde et des lignes de cap, même quand elles sont raides', () => {
    // Le cas vu en 1366×650 : la ligne du cap monte d'un coup juste au-dessus du dernier point.
    const corde = Array.from({ length: 30 }, (_, i) => [700 + i * 4, 501] as [number, number])
    const { boites } = placerCaps(
      [816, 500],
      [926, 320],
      [926, 500],
      { but: 130, conseil: 220 },
      15,
      0.69,
      corde,
    )
    const conseil = boites[1]!
    expect(corde.some(([x, y]) => x > conseil.x && y > conseil.y && y < conseil.y + conseil.h)).toBe(false)
    expect(conseil.y).toBeGreaterThan(501) // au-dessus, la ligne du cap la barrerait
  })
})

describe('Souplesse de la corde', () => {
  it('part de l’ancienne forme et arrive exactement sur la nouvelle', () => {
    const a = repartir([
      [0, 0],
      [100, 50],
    ])
    const b = repartir([
      [0, 80],
      [40, 10],
      [100, 20],
    ])
    expect(a).toHaveLength(b.length)
    entreDeux(a, b, 0, 60).forEach((p, i) => expect(p[1]).toBeCloseTo(a[i]![1]))
    entreDeux(a, b, 1, 60).forEach((p, i) => expect(p[1]).toBeCloseTo(b[i]![1]))
    // En route, elle pend sous le chemin direct.
    const milieu = entreDeux(a, a, 0.33, 60)[100]!
    expect(milieu[1]).toBeGreaterThan(a[100]![1] + 40)
  })
})
