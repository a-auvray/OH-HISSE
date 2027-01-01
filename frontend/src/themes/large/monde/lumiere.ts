import { hauteurDansLeJour, journee, soleilA } from './astres'

/*
 * La lumière du large : de l'heure réelle aux couleurs du ciel, de l'eau et de
 * l'astre. Tout ici est du calcul pur (testé), le dessin est dans peintre.ts.
 */

export type Couleur = [number, number, number]

export const mix = (a: number, b: number, t: number): number => a + (b - a) * t
export const borne = (x: number, a = 0, b = 1): number => Math.min(b, Math.max(a, x))
export const lisse = (a: number, b: number, x: number): number => {
  const t = borne((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
/** sRVB → lumière linéaire. */
export const lineaire = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
export const hexa = (h: string): Couleur => [
  lineaire(parseInt(h.slice(1, 3), 16) / 255),
  lineaire(parseInt(h.slice(3, 5), 16) / 255),
  lineaire(parseInt(h.slice(5, 7), 16) / 255),
]

interface Heure {
  h: number
  /** zénith, milieu, horizon, halo, nuage clair, nuage sombre, eau, terre */
  couleurs: Couleur[]
  halo: number
}

const table = (lignes: readonly (readonly [number, string, number])[]): readonly Heure[] =>
  lignes.map(([h, c, halo]) => ({ h, couleurs: c.split(' ').map(hexa), halo }))

const HEURES = table([
  [0, '#030a22 #071e48 #1a576f #9fd0ff #40739f #071638 #04161f #010509', 0.3],
  [6.2, '#050c26 #0e2248 #2b4c6e #9fc4ff #56749f #0c1938 #05151f #02070e', 0.22],
  [7.5, '#0d1c52 #2b4a8c #9a86a8 #ff9a7a #8a7fae #1c2a5a #0a2233 #060c18', 0.28],
  [8.5, '#1f3f8e #6f86c4 #ffb48c #ff7a45 #ffb7a0 #4a5490 #153a52 #10192c', 0.65],
  [9.2, '#3869b4 #a3b9e0 #ffd9ae #ff9d55 #ffd9bd #7d8db6 #1b4a60 #1d2f44', 0.75],
  [10.8, '#2f7bc6 #93c3ea #e4eff2 #ffd9a0 #fff6ea #a3b8cd #12546a #29485c', 0.42],
  [13, '#2574c6 #86c0ea #dbeef4 #ffe2b4 #ffffff #a9bfd0 #0d5a6e #2b4c60', 0.36],
  [15.3, '#2f74bd #a6c4dc #ffe6bd #ffc06a #fff0d8 #a2abc0 #13536a #2c4356', 0.55],
  [16.5, '#28589c #d2b3a0 #ffc870 #ff9330 #ffcf98 #8c7a98 #1a4258 #1f2738', 0.85],
  [17.15, '#182c68 #8f4d7c #ff9445 #ff5f1e #f07c5a #3d2d62 #152f47 #130f22', 0.95],
  [17.9, '#0c1a50 #2c3d82 #c27a8c #ff7048 #7d5a90 #1f2558 #0b2038 #080a1a', 0.42],
  [18.8, '#07123a #172c5e #43527c #a9b8ff #425788 #0b1738 #06172a #03070f', 0.24],
  [20, '#030a22 #071e48 #1a576f #9fd0ff #40739f #071638 #04161f #010509', 0.3],
  [24, '#030a22 #071e48 #1a576f #9fd0ff #40739f #071638 #04161f #010509', 0.3],
])

/**
 * La même journée sous la tempête : acier et vert de gris à midi, cuivre et sang au couchant, bleu de nuit ensuite.
 * Tout y est sombre : l'encre claire s'y lit, même quand la foudre éclaire les nuages.
 */
const TEMPETES = table([
  [0, '#04070f #0a1420 #15242e #a9c8ee #33475a #060b13 #07191f #010406', 0.3],
  [6.4, '#060a16 #111a2c #202d3c #a9c0e8 #3f5068 #0a101c #081a22 #02050a', 0.26],
  [8.0, '#141a30 #2c2f48 #5e5266 #e0a0a0 #6a6078 #141a2c #0d2630 #070a12', 0.42],
  [9.0, '#262e42 #4c4c62 #927a78 #ffb48c #9a8a90 #202636 #12333c #0c131a', 0.7],
  [10.8, '#17252d #364a55 #668084 #fdf3de #8ca2a5 #0f1a20 #0b3b44 #0e181f', 0.92],
  [13, '#16242c #344a54 #62808a #f4fff9 #8fa8ae #0d171d #0a3d46 #0d1920', 1],
  [15.3, '#2b3742 #545c62 #8c8474 #ffdc9c #a09684 #202932 #10383e #141d24', 0.82],
  [16.5, '#252640 #4b3f58 #a0684e #ff8f3e #8e6670 #1d1c30 #122c38 #0c0f18', 0.95],
  [17.15, '#1a1c3c #3a2f52 #8c5048 #ff6e2c #775066 #151529 #0f2433 #09080f', 0.95],
  [17.9, '#0b1024 #22203c #54304a #ff6a52 #54384e #0d0d1c #0a1923 #05060d', 0.5],
  [18.8, '#070d1c #131f33 #232f40 #a9b8ff #36465c #080e1a #08181f #02050a', 0.3],
  [20, '#04070f #0a1420 #15242e #a9c8ee #33475a #060b13 #07191f #010406', 0.3],
  [24, '#04070f #0a1420 #15242e #a9c8ee #33475a #060b13 #07191f #010406', 0.3],
])

/** Le jour de référence, celui pour lequel les couleurs ont été réglées (24 décembre, Ouistreham). */
export const LEVER = 8.92
export const COUCHER = 17.1

/**
 * L'heure du jour de référence qui a la même lumière : le ciel suit le lever et le coucher du jour,
 * en été comme en hiver.
 */
export function heureDeReference(h: number, lever = LEVER, coucher = COUCHER): number {
  const t = ((h % 24) + 24) % 24
  const milieu = (lever + coucher) / 2
  const reperes: [number, number][] = [
    [0, 0],
    [Math.max(0.05, lever - 2.72), 6.2],
    [lever, LEVER],
    [milieu, (LEVER + COUCHER) / 2],
    [coucher, COUCHER],
    [Math.min(23.95, coucher + 2.9), 20],
    [24, 24],
  ]
  for (let i = 0; i < reperes.length - 1; i++) {
    const [a, ra] = reperes[i]!
    const [b, rb] = reperes[i + 1]!
    if (t <= b) return b === a ? rb : mix(ra, rb, (t - a) / (b - a))
  }
  return t
}

export interface Lumiere {
  couleurs: Couleur[]
  /** direction de l'astre, vers où il est */
  direction: Couleur
  azimut: number
  teinte: Couleur
  rayon: number
  lune: boolean
  nuit: number
  lampes: number
}

/** La lumière à une heure du jour de référence. `hausse` : ce que le soleil a de plus haut ce jour-là, en radians. */
export function lumiere(heure: number, hausse = 0, heures = HEURES): Lumiere {
  const h = ((heure % 24) + 24) % 24
  let i = 0
  while (i < heures.length - 2 && heures[i + 1]!.h <= h) i++
  const a = heures[i]!
  const b = heures[i + 1]!
  const t = lisse(a.h, b.h, h)
  const halo = mix(a.halo, b.halo, t)
  const couleurs = a.couleurs.map((c, k) => c.map((v, n) => mix(v, b.couleurs[k]![n]!, t)) as Couleur)
  couleurs[3] = couleurs[3]!.map((v) => v * halo) as Couleur

  const jour = h > 7.2 && h < 18.1
  let azimut: number, elevation: number, teinte: Couleur, rayon: number
  if (jour) {
    const u = (h - LEVER) / (COUCHER - LEVER)
    azimut = mix(0.62, -0.6, u)
    elevation = Math.sin(Math.PI * borne(u, -0.2, 1.2)) * 0.3 + hausse
    if (u < 0 || u > 1) elevation = -0.07 * Math.min(1, Math.abs(u < 0 ? u : u - 1) * 9)
    const d = lisse(0.02, 0.2, elevation)
    const force = mix(1.5, 2.6, d) * lisse(-0.06, 0.02, elevation)
    teinte = [force, mix(0.55, 0.93, d) * force, mix(0.22, 0.8, d) * force]
    rayon = mix(0.036, 0.026, d)
  } else {
    const u = ((h - 18.1 + 24) % 24) / 13.1
    azimut = mix(0.52, 0.4, u)
    elevation = 0.05 + 0.27 * Math.sin(Math.PI * borne(u * 0.94 + 0.06))
    const force = lisse(0, 0.06, u) * lisse(1, 0.94, u)
    teinte = [0.92 * force, 0.95 * force, force]
    rayon = 0.034
  }
  return {
    couleurs,
    direction: [
      Math.cos(elevation) * Math.sin(azimut),
      Math.sin(elevation),
      Math.cos(elevation) * Math.cos(azimut),
    ],
    azimut,
    teinte,
    rayon,
    lune: !jour,
    nuit: borne(1 - lisse(6.6, 8.2, h) + lisse(17.4, 18.7, h)),
    lampes: borne(1 - lisse(7.6, 8.8, h) + lisse(16.5, 17.6, h)),
  }
}

/** Le soleil des couleurs réglées est au plus bas de l'année ; au-delà de sa hauteur de midi, l'image se tasse. */
const DECLINAISON_REGLEE = -23.42
const MIDI_REGLE = 17.4
const TASSE = 4.5
/** Une vraie hauteur, en degrés, dans l'image, en radians : juste jusqu'à 17,4°, puis tassée pour rester dans le cadre. */
export const hauteurPeinte = (degres: number): number =>
  ((degres <= MIDI_REGLE ? degres : MIDI_REGLE + TASSE * (1 - Math.exp(-(degres - MIDI_REGLE) / TASSE))) *
    Math.PI) /
  180

export interface Instant {
  /** L'heure du jour de référence qui a la même lumière. */
  reference: number
  hausse: number
}

const heures = (n: number | string): number => {
  const d = new Date(n)
  return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600
}

let calculee: { jour: string; lever: number; coucher: number; declinaison: number } | null = null

/**
 * Le vrai moment du jour : `soleil` donne le lever et le coucher annoncés à Ouistreham ; pour un jour sans annonce
 * (ou sans réseau), ils sont calculés.
 */
export function momentDuJour(
  instant: number,
  soleil: readonly { lever: string; coucher: string }[] = [],
): Instant {
  const jour = new Date(instant).toDateString()
  if (calculee?.jour !== jour) {
    const { lever, coucher } = journee(instant)
    calculee = { jour, lever, coucher, declinaison: soleilA((lever + coucher) / 2).declinaison }
  }
  const annonce = soleil.find((s) => new Date(s.lever).toDateString() === jour)
  const lever = heures(annonce?.lever ?? calculee.lever)
  const coucher = heures(annonce?.coucher ?? calculee.coucher)
  const h = heures(instant)
  const u = (h - lever) / (coucher - lever)
  // L'arc réglé est celui du solstice d'hiver ; les autres jours s'en écartent de la vraie différence de hauteur.
  const hausse =
    u > 0 && u < 1
      ? hauteurPeinte(hauteurDansLeJour(calculee.declinaison, u)) -
        hauteurPeinte(hauteurDansLeJour(DECLINAISON_REGLEE, u))
      : 0
  return { reference: heureDeReference(h, lever, coucher), hausse }
}

/** La lumière de la tempête au même moment ; `degage` : 1 au-dessus des nuages, où le ciel reste celui de l'heure. */
export function lumiereDeTempete({ reference, hausse }: Instant, degage = 0): Lumiere {
  const l = lumiere(reference, hausse, TEMPETES)
  // La lune se tient un peu plus bas que par temps clair : dans la déchirure, sous les textes du haut.
  if (l.lune) l.direction = [l.direction[0], 0.05 + l.direction[1] * 0.8, l.direction[2]]
  if (degage <= 0) return l
  // Là-haut le bleu est profond, même à midi : on lit les pages à l'encre claire, et la foudre se voit.
  const claire = ternir(lumiere(reference, hausse), 0.16)
  claire.couleurs = claire.couleurs.map((c, i) => {
    const clarte = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
    const plafond = i === 4 ? 0.34 : 0.13
    return c.map((v) => (v * plafond) / (plafond + clarte)) as Couleur
  })
  return {
    ...claire,
    couleurs: l.couleurs.map((c, i) => c.map((v, n) => mix(v, claire.couleurs[i]![n]!, degage)) as Couleur),
  }
}

/** L'élan de l'appli : deux tractions sur la corde. « Oh… hisse ! » */
export function hisse(t: number): number {
  if (t <= 0) return 0
  if (t >= 1) return 1
  if (t < 0.4) return 0.47 * (1 - (1 - t / 0.4) ** 3)
  if (t < 0.52) return 0.47 - 0.02 * Math.sin(((t - 0.4) / 0.12) * Math.PI)
  const u = (t - 0.52) / 0.48
  return 0.47 + 0.53 * (1 + 1.9 * (u - 1) ** 3 + 0.9 * (u - 1) ** 2)
}

export const sorti = (t: number): number => 1 - (1 - borne(t)) ** 4

/** Ce que la météo ajoute à la scène, chaque part de 0 (rien) à 1 (au plus fort). */
export interface Temps {
  pluie: number
  neige: number
  brume: number
  orage: number
}

/** Pluie, neige, brume et orage d'après le code météo de l'OMM (celui d'Open-Meteo). */
export function tempsQuIlFait(code: number | null | undefined): Temps {
  const t: Temps = { pluie: 0, neige: 0, brume: 0, orage: 0 }
  if (code == null) return t
  const fort = (faible: number, moyen: number, franc: number, base: number) =>
    code <= base ? faible : code <= base + 2 ? moyen : franc
  if (code === 45 || code === 48) t.brume = 0.95
  else if (code >= 51 && code <= 57) Object.assign(t, { pluie: fort(0.22, 0.32, 0.42, 51), brume: 0.3 })
  else if (code >= 61 && code <= 67) Object.assign(t, { pluie: fort(0.5, 0.72, 0.95, 61), brume: 0.22 })
  else if (code >= 71 && code <= 77) Object.assign(t, { neige: fort(0.45, 0.7, 1, 71), brume: 0.35 })
  else if (code >= 80 && code <= 82) Object.assign(t, { pluie: 0.6 + 0.2 * (code - 80), brume: 0.15 })
  else if (code === 85 || code === 86) Object.assign(t, { neige: code === 85 ? 0.6 : 1, brume: 0.3 })
  else if (code >= 95) Object.assign(t, { pluie: 0.9, brume: 0.25, orage: 1 })
  return t
}

/**
 * Un ciel couvert éteint les couleurs et l'astre. `voile` : 0 ciel dégagé, 1 plafond bas.
 * L'eau et la terre suivent moins : c'est le ciel qui se ferme.
 */
export function ternir(l: Lumiere, voile: number): Lumiere {
  if (voile <= 0) return l
  const couleurs = l.couleurs.map((c, i) => {
    const gris = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
    const k = voile * [0.62, 0.6, 0.5, 0.75, 0.6, 0.55, 0.3, 0.2][i]!
    const ombre = 1 - voile * [0.3, 0.26, 0.18, 0.7, 0.34, 0.2, 0.15, 0.1][i]!
    return [0.94, 1, 1.07].map((t, n) => mix(c[n]!, gris * t, k) * ombre) as Couleur
  })
  return { ...l, couleurs, teinte: l.teinte.map((v) => v * (1 - 0.6 * voile)) as Couleur }
}

/** Lumière linéaire → sRVB, de 0 à 255. */
const octet = (c: number): number =>
  Math.round(255 * borne(c <= 0.0031308 ? c * 12.92 : 1.055 * borne(c) ** (1 / 2.4) - 0.055))
export const enCss = ([r, v, b]: Couleur): string => `rgb(${octet(r)} ${octet(v)} ${octet(b)})`

/**
 * Le même ciel en dégradé, du haut vers le bas de l'écran : il tient la place du monde pendant que la
 * carte graphique se prépare, et le remplace sur une machine qui ne sait pas le peindre.
 * `y` : 0 en haut de l'écran, 1 en bas. Les deux derniers repères sont l'eau, sous l'horizon.
 */
export function cielSimple(l: Lumiere, horizon: number): { y: number; couleur: Couleur }[] {
  const [zenith, milieu, bas, , , , eau] = l.couleurs as [
    Couleur,
    Couleur,
    Couleur,
    Couleur,
    Couleur,
    Couleur,
    Couleur,
  ]
  const entre = (a: Couleur, b: Couleur, t: number) => a.map((v, i) => mix(v, b[i]!, t)) as Couleur
  return [
    { y: 0, couleur: entre(zenith, milieu, 0.35) },
    { y: horizon * 0.62, couleur: entre(milieu, bas, 0.22) },
    { y: horizon, couleur: bas },
    { y: horizon, couleur: entre(bas, eau, 0.35) },
    { y: horizon + (1 - horizon) * 0.42, couleur: entre(eau, milieu, 0.12) },
    { y: 1, couleur: eau.map((v) => v * 0.45) as Couleur },
  ]
}

export interface Ressort {
  v: number
  x: number
}

/** Un pas de ressort ; amortissement 1 = il arrive sans dépasser. */
export function pasDeRessort(r: Ressort, cible: number, raideur: number, dt: number, amorti = 1): void {
  r.v += (raideur * raideur * (cible - r.x) - 2 * amorti * raideur * r.v) * dt
  r.x += r.v * dt
}
