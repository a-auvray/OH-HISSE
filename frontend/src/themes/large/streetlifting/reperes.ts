/** Les calculs de la planche d'analyse, sans React : où tombe chaque séance, quoi écrire, et où. */
import type { ObjectifLu, PeriodeColoree, PointEvolution } from '../../../api/types'
import { dateCourte, depuisIso, nombre } from '../../../commun/format'
import type { Metrique, Point } from '../../../espaces/streetlifting/chronologie'
import type { Bande } from '../../../espaces/streetlifting/periodes'
import { graduations } from '../../papier/courbe'
import { adoucir, type Point as XY } from '../pieces/torons'

const JOUR = 24 * 3600 * 1000
const instant = (iso: string) => depuisIso(iso).getTime()

/** Ce que l'on peut lire sur la planche : un point de la corde, une séance sans cette mesure, ou le cap. */
export interface Repere {
  cle: string
  date: string
  genre: 'point' | 'sans-mesure' | 'objectif'
  /** La valeur sur l'axe ; `null` si la séance n'a pas cette mesure. */
  valeur: number | null
  point?: Point
  /** Les séances de ce jour-là, telles que l'API les donne. */
  seances: PointEvolution[]
}

/**
 * Les repères, dans l'ordre du temps. Le max estimé ne sort que de certaines séances : les autres restent
 * lisibles à leur date, sans être mises sur la corde.
 */
export function reperesDe(
  points: readonly Point[],
  brut: readonly PointEvolution[],
  metrique: Metrique,
  parSeance: boolean,
  objectif: ObjectifLu | null,
): Repere[] {
  const duJour = (date: string) => (parSeance ? brut.filter((s) => s.date === date) : [])
  const reperes: Repere[] = points.map((point) => ({
    cle: point.date,
    date: point.date,
    genre: 'point',
    valeur: point.valeur,
    point,
    seances: duJour(point.date),
  }))
  if (metrique === 'e1rm_lest_kg' && parSeance) {
    const vues = new Set(points.map((p) => p.date))
    for (const { date } of brut) {
      if (vues.has(date)) continue
      vues.add(date)
      reperes.push({ cle: date, date, genre: 'sans-mesure', valeur: null, seances: duJour(date) })
    }
  }
  reperes.sort((a, b) => a.date.localeCompare(b.date))
  if (objectif && reperes.length > 0)
    reperes.push({
      cle: 'objectif',
      date: objectif.date_cible,
      genre: 'objectif',
      valeur: objectif.valeur_cible_kg,
      seances: [],
    })
  return reperes
}

/** L'objectif de max en cours sur cet exercice : le principal d'abord, sinon le plus proche. */
export function objectifDe(objectifs: readonly ObjectifLu[], exerciceId: number | null): ObjectifLu | null {
  return (
    objectifs
      .filter((o) => o.exercice_id === exerciceId && o.statut === 'en_cours')
      .sort(
        (a, b) => Number(b.principal) - Number(a.principal) || a.date_cible.localeCompare(b.date_cible),
      )[0] ?? null
  )
}

export interface Cadre {
  largeur: number
  hauteur: number
  /** Taille d'un pixel de la maquette sur cet écran. */
  u: number
}

export interface Marque extends Repere {
  x: number
  y: number | null
}

export interface Trace {
  marques: Marque[]
  /** La corde : sa ligne, son épaisseur, le rayon de ses anneaux. */
  corde: XY[]
  epaisseur: number
  /** Où la corde est accrochée à la coque, quand elle n'a pas deux mesures à relier. */
  pitons: XY[]
  anneau: number
  graduees: { valeur: number; y: number }[]
  haut: number
  bas: number
  /** Bord droit des données : au-delà, c'est l'avenir (le cap). */
  fin: number
  /** L'échéance est trop loin pour tenir à l'échelle : l'axe du temps est coupé, et ça se voit. */
  coupure: number | null
  conseil: { x: number; y: number } | null
  barre: number
  bandes: BandePosee[]
  /** Leurs noms ; `null` s'ils ne tiennent pas tous. */
  noms: NomDeBande[] | null
}

export interface BandePosee {
  id: number
  couleur: string
  libelle: string
  x: number
  largeur: number
}

export interface NomDeBande {
  id: number
  couleur: string
  x: number
  rang: number
  texte: string
}

/** Part de la largeur laissée à l'avenir quand il est trop loin pour l'échelle du passé. */
const AVENIR = 0.24

/** La taille des petits textes de la planche. */
export const tailleTexte = (u: number): number => Math.max(15, 17 * u)

/**
 * Le nom de chaque période au-dessus de sa bande, sur trois rangs au plus. `null` : ils ne tiennent pas tous,
 * et la liste des périodes, avec leurs dates, prend le relais.
 */
export function nommerBandes(bandes: readonly BandePosee[], fin: number, corps: number): NomDeBande[] | null {
  const fins = [-Infinity, -Infinity, -Infinity]
  const noms: NomDeBande[] = []
  for (const b of bandes) {
    const voulue = b.libelle.length * corps * 0.53
    const rang = fins.findIndex((f) => b.x > f + corps * 0.7)
    // Un nom peut déborder de sa bande ; au bord droit, un nom trop long finit par « … ».
    const place = Math.max(b.largeur, fin - b.x)
    if (rang < 0 || place < Math.min(voulue, corps * 4)) return null
    const tient = Math.floor(place / (corps * 0.53))
    const texte = b.libelle.length > tient ? `${b.libelle.slice(0, tient - 1).trimEnd()}…` : b.libelle
    fins[rang] = b.x + Math.min(voulue, place)
    noms.push({ id: b.id, couleur: b.couleur, x: b.x, rang, texte })
  }
  return noms
}

/** Une corde détendue entre deux points : elle pend. */
export function pendre(de: XY, a: XY, creux: number, n = 40): XY[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n
    return [de[0] + (a[0] - de[0]) * t, de[1] + (a[1] - de[1]) * t + creux * 4 * t * (1 - t)] as const
  })
}

export function tracer({
  reperes,
  cadre,
  barres,
  conseilKg,
  bandes,
  periodes,
}: {
  reperes: readonly Repere[]
  cadre: Cadre
  barres: boolean
  conseilKg: number | null
  /** Les périodes déjà placées sur des barres régulières… */
  bandes: readonly Bande[]
  /** … et les mêmes, datées, pour les placer sur l'axe du temps. */
  periodes: readonly PeriodeColoree[]
}): Trace {
  const { largeur, hauteur, u } = cadre
  const bas = hauteur - Math.max(40, 52 * u)
  const gauche = Math.max(20, 32 * u)
  const droite = largeur - Math.max(52, 84 * u)
  const points = reperes.filter((r) => r.genre === 'point')
  const but = reperes.find((r) => r.genre === 'objectif')
  const passes = reperes.filter((r) => r.genre !== 'objectif')

  // ---------- le temps ----------
  const temps = passes.map((r) => instant(r.date))
  const t0 = Math.min(...temps)
  const t1 = Math.max(...temps)
  const tBut = but ? instant(but.date) : t1
  const pas = largeur / Math.max(1, passes.length)
  const passe = Math.max(t1 - t0, 7 * JOUR)
  // Un cap lointain écraserait le passé : on coupe l'axe plutôt que de tricher en silence.
  const seul = t1 === t0
  const coupe = but !== undefined && !seul && tBut - t1 > passe * 0.75
  const largeurPassee = coupe ? (droite - gauche) * (1 - AVENIR) : droite - gauche
  const borne = coupe ? t1 : Math.max(t1, tBut)
  const xDe = (t: number) =>
    seul
      ? gauche + (droite - gauche) * (0.34 + (borne === t0 ? 0 : (0.66 * (t - t0)) / (borne - t0)))
      : gauche + ((t - t0) / (borne - t0)) * largeurPassee
  const xRepere = (r: Repere, i: number) =>
    barres ? (i + 0.5) * ((largeur - Math.max(52, 84 * u)) / passes.length) : xDe(instant(r.date))
  const xBut = coupe ? droite : xDe(tBut)

  // ---------- les périodes ----------
  const placees = barres
    ? bandes.map((b) => {
        const l = largeur - Math.max(52, 84 * u)
        return { ...b, x: b.de * l, largeur: Math.max(3, (b.a - b.de) * l) }
      })
    : borne === t0
      ? []
      : periodes.flatMap((p) => {
          const a = Math.max(gauche, xDe(instant(p.debut) - JOUR / 2))
          const b = Math.min(gauche + largeurPassee, xDe(instant(p.fin) + JOUR / 2))
          return b > a ? [{ ...p, x: a, largeur: Math.max(3, b - a) }] : []
        })

  const bandesPosees = placees.map(({ id, couleur, libelle, x, largeur: l }) => ({
    id,
    couleur,
    libelle,
    x,
    largeur: l,
  }))
  const petit = tailleTexte(u)
  const noms = nommerBandes(bandesPosees, barres ? largeur : gauche + largeurPassee, petit)
  const rangs = noms?.length ? Math.max(...noms.map((n) => n.rang)) + 1 : 0
  /** Le haut de la planche laisse la place des noms de périodes. */
  const haut = petit * (1.6 + 1.3 * rangs)

  // ---------- la hauteur ----------
  const valeurs = [
    ...points.map((p) => p.valeur ?? 0),
    ...(but?.valeur != null ? [but.valeur] : []),
    ...(but && conseilKg !== null ? [conseilKg] : []),
  ]
  const min = valeurs.length ? Math.min(...valeurs) : 0
  const max = valeurs.length ? Math.max(...valeurs) : 1
  const marge = (max - min) * 0.14 || Math.max(1, Math.abs(max) * 0.08)
  const [v0, v1] = barres ? [0, max * 1.08 || 1] : [min - marge, max + marge]
  const yDe = (v: number) => bas - ((v - v0) / (v1 - v0)) * (bas - haut)
  const graduees = (points.length ? graduations(v0, v1, 5) : []).map((valeur) => ({ valeur, y: yDe(valeur) }))

  const marques: Marque[] = reperes.map((r, i) => ({
    ...r,
    x: r.genre === 'objectif' ? xBut : xRepere(r, i),
    y: r.valeur === null ? null : yDe(r.valeur),
  }))
  const noeuds = marques.flatMap((m) => (m.genre === 'point' && m.y !== null ? [[m.x, m.y] as const] : []))

  // ---------- la corde ----------
  const n = noeuds.length
  const serre = Math.min(1, Math.max(0.5, 1.12 - n / 90))
  const epaisseur = Math.max(6, 13 * u) * (barres ? 0.62 : serre)
  let corde: XY[]
  if (barres && n > 0) {
    corde = [
      [0, bas + epaisseur / 2],
      [largeur - Math.max(52, 84 * u), bas + epaisseur / 2],
    ]
  } else if (n > 1) corde = adoucir(noeuds, Math.max(6, Math.round(240 / n)))
  // Une seule mesure n'a pas de tendance : la charge pend au bout de sa corde.
  else if (noeuds[0]) corde = [[noeuds[0][0], 14 * u], noeuds[0]]
  else corde = pendre([14 * u, 20 * u], [largeur - 14 * u, 20 * u], hauteur * 0.22)

  const ecartMoyen = n > 1 ? (noeuds.at(-1)![0] - noeuds[0]![0]) / (n - 1) : largeur
  return {
    marques,
    corde,
    epaisseur,
    // Une corde qui ne court pas d'une mesure à l'autre est frappée sur un piton de la coque.
    pitons: n > 1 || barres ? [] : n === 1 ? [corde[0]!] : [corde[0]!, corde.at(-1)!],
    anneau: Math.min(Math.max(8, 13 * u), Math.max(3.5, ecartMoyen * 0.24)),
    graduees,
    haut,
    bas,
    fin: gauche + largeurPassee,
    coupure: coupe ? gauche + (droite - gauche) * (1 - AVENIR / 2) : null,
    conseil: but && conseilKg !== null ? { x: xBut, y: yDe(conseilKg) } : null,
    barre: Math.min(110 * u, pas * 0.66),
    bandes: bandesPosees,
    noms,
  }
}

// ---------- les étiquettes ----------

export interface Boite {
  x: number
  y: number
  l: number
  h: number
}
export const seTouchent = (a: Boite, b: Boite, air = 4): boolean =>
  a.x < b.x + b.l + air && b.x < a.x + a.l + air && a.y < b.y + b.h + air && b.y < a.y + a.h + air

export interface Etiquette {
  cle: string
  x: number
  y: number
  texte: string
}

/** Hauteur de la corde à une abscisse (elle va toujours de gauche à droite). */
function hauteurDeCorde(corde: readonly XY[], x: number): number | null {
  for (let i = 1; i < corde.length; i++) {
    const [ax, ay] = corde[i - 1]!
    const [bx, by] = corde[i]!
    if (x >= ax && x <= bx) return bx === ax ? ay : ay + ((by - ay) * (x - ax)) / (bx - ax)
  }
  return null
}

/**
 * Les valeurs écrites sur la corde. Les plus utiles d'abord (la dernière, la première, les extrêmes), et
 * seulement celles qui ne touchent ni une autre étiquette ni la corde : les autres se lisent au fil à plomb.
 */
export function etiqueterValeurs(
  trace: Trace,
  corps: number,
  obstacles: readonly Boite[],
  barres: boolean,
): Etiquette[] {
  const points = trace.marques.filter((m) => m.genre === 'point' && m.y !== null)
  if (points.length === 0) return []
  const parValeur = [...points].sort((a, b) => (a.valeur ?? 0) - (b.valeur ?? 0))
  const ordre = [...new Set([points.at(-1)!, points[0]!, parValeur.at(-1)!, parValeur[0]!, ...points])]
  const placees: Boite[] = [...obstacles]
  const etiquettes: Etiquette[] = []
  const dense = points.length > 14
  ordre.forEach((m, rang) => {
    if (dense && rang > 3) return
    if (barres && m.valeur === 0) return
    const texte = nombre(m.valeur ?? 0)
    const l = texte.length * corps * 0.46
    const y = m.y!
    const i = points.indexOf(m)
    if (!barres && points.length === 1) {
      // Seule, la mesure pend à sa corde : son chiffre se met à côté.
      etiquettes.push({ cle: m.cle, x: m.x - trace.anneau - 12 - l / 2, y: y + corps * 0.32, texte })
      return
    }
    const voisins = [points[i - 1]?.y, points[i + 1]?.y].filter((v) => v != null)
    // Sur un creux on écrit dessous, sur une bosse dessus : la corde ne passe pas là.
    const creux = voisins.length > 0 && voisins.every((v) => v <= y)
    const dessus = y - trace.anneau - corps * 1.02 - 4
    const dessous = y + trace.anneau + corps * 0.3 + 4
    for (const haut of barres ? [y - corps * 1.1] : creux ? [dessous, dessus] : [dessus, dessous]) {
      const boite = { x: m.x - l / 2, y: haut, l, h: corps * 0.86 }
      if (haut < trace.haut - corps * 1.4 || haut + boite.h > trace.bas) continue
      if (placees.some((p) => seTouchent(boite, p))) continue
      // Un chiffre plus large que sa barre ne doit pas s'écrire sur la voisine.
      if (
        barres &&
        points.some((p) => p !== m && Math.abs(p.x - m.x) < (l + trace.barre) / 2 && p.y! < y + 2)
      )
        continue
      if (!barres) {
        const traverse = [0.05, 0.3, 0.5, 0.7, 0.95].some((t) => {
          const c = hauteurDeCorde(trace.corde, boite.x + l * t)
          const air = trace.epaisseur * 0.7
          return c !== null && c > boite.y - air && c < boite.y + boite.h + air
        })
        if (traverse) continue
      }
      placees.push(boite)
      etiquettes.push({ cle: m.cle, x: m.x, y: haut + corps * 0.78, texte })
      return
    }
  })
  return etiquettes
}

/** Les dates sous l'axe : la dernière, la première et le cap d'abord, puis ce qui tient. */
export function etiqueterDates(trace: Trace, corps: number, largeur: number): Etiquette[] {
  const { marques } = trace
  if (marques.length === 0) return []
  const but = marques.find((m) => m.genre === 'objectif')
  const passees = marques.filter((m) => m !== but)
  const ordre = [...new Set([passees.at(-1), passees[0], but, ...passees])].filter((m) => m !== undefined)
  const placees: Boite[] = []
  return ordre.flatMap((m) => {
    const texte = dateCourte(m.date)
    const l = texte.length * corps * 0.54
    const x = Math.min(Math.max(m.x, l / 2), largeur - l / 2)
    const boite = { x: x - l / 2, y: 0, l, h: corps }
    if (placees.some((p) => seTouchent(boite, p, corps * 0.8))) return []
    placees.push(boite)
    return [{ cle: m.cle, x, y: 0, texte }]
  })
}

interface Ligne {
  x0: number
  y0: number
  x1: number
  y1: number
}

/**
 * Où écrire les deux caps, à gauche de leur point : au-dessus ou en dessous, là où le texte ne touche ni une
 * ligne de cap, ni l'autre nom, ni la corde et ses anneaux.
 */
export function placerCaps(
  depart: XY,
  but: XY,
  conseil: XY | null,
  largeurs: { but: number; conseil: number },
  corps: number,
  u: number,
  corde: readonly XY[] = [],
): { but: number; conseil: number | null; boites: Boite[] } {
  const lignes: Ligne[] = [but, ...(conseil ? [conseil] : [])].map(([x1, y1]) => ({
    x0: depart[0],
    y0: depart[1],
    x1,
    y1,
  }))
  const boites: Boite[] = []
  const marge = Math.max(8, 10 * u)
  const poser = ([x, y]: XY, l: number): number => {
    const ecart = Math.max(10, 14 * u)
    const boite = (haut: number): Boite => ({ x: x - 20 * u - l, y: haut, l, h: corps })
    const libre = (b: Boite) =>
      !boites.some((a) => seTouchent(a, b, 2)) &&
      !corde.some(
        ([cx, cy]) =>
          cx > b.x - marge && cx < b.x + b.l + marge && cy > b.y - marge && cy < b.y + b.h + marge,
      ) &&
      lignes.every((g) => {
        // Ce que la ligne occupe en hauteur, là où elle passe au-dessus ou au-dessous du texte.
        const a = Math.max(b.x, g.x0)
        const z = Math.min(b.x + b.l, g.x1)
        if (z <= a) return true
        const py = (px: number) => g.y0 + ((g.y1 - g.y0) * (px - g.x0)) / (g.x1 - g.x0)
        return Math.max(py(a), py(z)) < b.y - 3 || Math.min(py(a), py(z)) > b.y + b.h + 3
      })
    const essais = [0, 10, 20, 32, 46].flatMap((e) => [
      boite(y - ecart - corps * 0.8 - e * u),
      boite(y + ecart - corps * 0.2 + e * u),
    ])
    const choix = essais.find(libre) ?? essais[0]!
    boites.push(choix)
    return choix.y + corps * 0.82
  }
  const yBut = poser(but, largeurs.but)
  return { but: yBut, conseil: conseil ? poser(conseil, largeurs.conseil) : null, boites }
}
