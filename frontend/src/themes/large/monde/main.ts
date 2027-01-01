import { borne, lisse, mix, pasDeRessort, type Ressort } from './lumiere'

/*
 * Ce que la main fait au monde. Une seule loi partout : un geste, une réponse physique, un amorti. La main tient une
 * lumière, ouvre un sillage dans l'eau, écarte ce qui flotte au fond ; puis tout revient au calme, et ne coûte plus rien.
 */

/** Tailles des tableaux du shader (monde.frag) : le sillage, les ronds dans l'eau, les poignées de bulles. */
export const SILLAGE = 24
export const RONDS = 4
export const BULLES = 3
/** Ce que chaque trace dure, en secondes. */
const VIE_SILLAGE = 1.9
const VIE_ROND = 3.2
const VIE_BULLES = 6
/** Sans bouger tout ce temps, la main n'est plus là. */
const PATIENCE = 1.1
/** La vitesse à laquelle un rond s'élargit et la largeur de sa vague, en fraction de la distance à l'œil. */
const ELAN_ROND = 0.105
const VAGUE = 0.02
const FOCALE = 0.83
/** La hauteur de l'œil au-dessus de l'eau (mer() dans monde.frag). */
const OEIL = 1.55

export type Milieu = 'coque' | 'eau' | 'fond' | 'ciel'
/** D'où l'on regarde : lacet, assiette, roulis, et la place le long de la côte. */
export interface Regard {
  camera: readonly [number, number, number]
  x: number
}

/** Un point de l'écran (en hauteurs, depuis le milieu) posé sur l'eau : x, z, et la distance. Null au-dessus. */
export function surLEau(px: number, py: number, { camera, x }: Regard): [number, number, number] | null {
  const [lacet, assiette, roulis] = camera
  const cr = Math.cos(roulis)
  const sr = Math.sin(roulis)
  const a = (cr * px - sr * py) * FOCALE
  const b = (sr * px + cr * py) * FOCALE
  const n = 1 / Math.hypot(a, b, 1)
  const y = (b * Math.cos(assiette) + Math.sin(assiette)) * n
  if (y > -0.012) return null
  const z = (Math.cos(assiette) - b * Math.sin(assiette)) * n
  const t = OEIL / -y
  const wx = (a * n * Math.cos(lacet) + z * Math.sin(lacet)) * t
  const wz = (z * Math.cos(lacet) - a * n * Math.sin(lacet)) * t
  return [wx + x * 3, wz, Math.hypot(wx, wz)]
}

/** Le pied de ce qui flotte, à l'écran : son milieu, puis le bas et le haut de ce qui touche l'eau. */
export type Pied = readonly [number, number, number]

interface Trace {
  x: number
  z: number
  /** La distance à l'œil quand elle a été faite : au loin, une vague de même taille à l'écran est plus grande. */
  d: number
  age: number
  force: number
}

/** La demi-largeur d'un sillage à cet âge, et ce qu'il en reste. */
export const largeurDuSillage = (d: number, age: number): number => d * (0.008 + 0.055 * age)
export const resteDuSillage = (age: number): number => borne(1 - age / VIE_SILLAGE) ** 1.6
/** Le rayon d'un rond à cet âge, et ce qu'il en reste. */
export const rayonDuRond = (d: number, age: number): number => d * ELAN_ROND * age
export const resteDuRond = (age: number): number => borne(age / 0.1) * borne(1 - age / VIE_ROND) ** 2

/** De quoi peindre la réponse du monde ; tout à zéro au repos. */
export interface Reponse {
  /** La main : place à l'écran, présence, élan (0 à 1). */
  main: [number, number, number, number]
  /** Combien de traces, de ronds et de poignées de bulles sont vivants. */
  nombres: [number, number, number]
  sillage: Float32Array
  ronds: Float32Array
  /** La largeur de vague de chaque rond. */
  vagues: Float32Array
  bulles: Float32Array
  /** Le balancement de la bouée, du navire (en radians), et l'enfoncement du navire. */
  balance: [number, number, number]
  /** L'écart de la lampe, en hauteurs d'écran. */
  lampe: number
}

export const AU_REPOS: Reponse = {
  main: [0, 0, 0, 0],
  nombres: [0, 0, 0],
  sillage: new Float32Array(SILLAGE * 4),
  ronds: new Float32Array(RONDS * 4),
  vagues: new Float32Array(RONDS),
  bulles: new Float32Array(BULLES * 4),
  balance: [0, 0, 0],
  lampe: 0,
}

export class Main {
  readonly reponse: Reponse = {
    ...AU_REPOS,
    main: [0, 0, 0, 0],
    nombres: [0, 0, 0],
    sillage: new Float32Array(SILLAGE * 4),
    ronds: new Float32Array(RONDS * 4),
    vagues: new Float32Array(RONDS),
    bulles: new Float32Array(BULLES * 4),
    balance: [0, 0, 0],
  }
  private x: Ressort = { x: 0, v: 0 }
  private y: Ressort = { x: 0, v: 0 }
  private vise: [number, number] = [0, 0]
  private presence = 0
  private elan = 0
  /** Le temps que la main est encore là sans bouger. */
  private reste = 0
  private bouge = false
  private sillage: Trace[] = []
  private ronds: Trace[] = []
  private bulles: Trace[] = []
  private bouee: Ressort = { x: 0, v: 0 }
  private navire: Ressort = { x: 0, v: 0 }
  private lampe: Ressort = { x: 0, v: 0 }
  private graine = 1

  /** La main passe par là. */
  passer(x: number, y: number): void {
    if (this.presence < 0.02) this.sauter(x, y)
    this.vise = [x, y]
    this.reste = PATIENCE
    this.bouge = true
  }

  /** La main appuie : un rond dans l'eau, une poignée de bulles au fond, une lueur ailleurs. */
  appuyer(x: number, y: number, milieu: Milieu, regard: Regard): void {
    if (this.presence < 0.02) this.sauter(x, y)
    this.vise = [x, y]
    this.reste = PATIENCE
    if (milieu === 'fond') {
      this.graine = (this.graine * 16807) % 2147483647
      this.bulles = [...this.bulles, { x, z: y, d: 0, age: 0, force: this.graine % 97 }].slice(-BULLES)
    } else if (milieu === 'eau') {
      const w = surLEau(x, y, regard)
      if (w) this.ronds = [...this.ronds, { x: w[0], z: w[1], d: w[2], age: 0, force: 1 }].slice(-RONDS)
    }
  }

  private sauter(x: number, y: number): void {
    Object.assign(this.x, { x, v: 0 })
    Object.assign(this.y, { x: y, v: 0 })
  }

  /** Tout s'arrête net : les animations sont coupées, ou le monde se ferme. */
  oublier(): void {
    this.presence = this.elan = this.reste = 0
    this.sillage = []
    this.ronds = []
    this.bulles = []
    for (const r of [this.bouee, this.navire, this.lampe]) Object.assign(r, { x: 0, v: 0 })
    this.ecrire()
  }

  /**
   * Un pas de temps. `bouee`, `navire` : leur pied à l'écran ; `lampe` : la lampe sous l'eau, ou null si elle est
   * loin. Vrai tant que quelque chose bouge encore.
   */
  avancer(
    dt: number,
    milieu: Milieu,
    regard: Regard,
    pieds: {
      bouee: Pied
      navire: Pied
      lampe: readonly [number, number] | null
    },
  ): boolean {
    if (!this.vivant) return false
    this.reste -= dt
    const la = this.reste > 0
    const [ax, ay] = [this.x.x, this.y.x]
    const pas = Math.max(1, Math.ceil(dt / 0.008))
    for (let i = 0; i < pas; i++) {
      pasDeRessort(this.x, this.vise[0], 13, dt / pas)
      pasDeRessort(this.y, this.vise[1], 13, dt / pas)
    }
    const vitesse = Math.hypot(this.x.x - ax, this.y.x - ay) / Math.max(dt, 0.001)
    this.presence = vers(this.presence, la ? 1 : 0, dt * (la ? 7 : 2.2))
    this.elan = vers(this.elan, la ? lisse(0.02, 0.9, vitesse) : 0, dt * (vitesse > 0.1 ? 9 : 1.7))

    this.creuser(milieu === 'eau' && this.bouge && la ? regard : null, vitesse)
    this.bouge = false
    for (const [liste, vie] of [
      [this.sillage, VIE_SILLAGE],
      [this.ronds, VIE_ROND],
      [this.bulles, VIE_BULLES],
    ] as const) {
      for (const t of liste) t.age += dt
      while (liste.length && liste[0]!.age >= vie) liste.shift()
    }

    // Ce qui flotte sent passer la vague, où qu'elle touche sa coque ; ce qui pend sent passer la main.
    const pente = ([px, bas, haut]: Pied) => {
      if (this.sillage.length + this.ronds.length === 0) return 0
      let forte = 0
      for (let i = 0; i < 4; i++) {
        const w = surLEau(px, mix(bas, haut, i / 3), regard)
        const p = w ? this.houle(w[0], w[1]) : 0
        if (Math.abs(p) > Math.abs(forte)) forte = p
      }
      return forte
    }
    const [pb, pn] = [pente(pieds.bouee), pente(pieds.navire)]
    if (pieds.lampe && la) {
      const ecart = Math.hypot(this.x.x - pieds.lampe[0], this.y.x - pieds.lampe[1])
      this.lampe.v += borne(this.x.v, -1.6, 1.6) * (1 - lisse(0.03, 0.17, ecart)) * dt * 0.45
    }
    for (let i = 0; i < pas; i++) {
      pasDeRessort(this.bouee, borne(pb, -0.5, 0.5) * 0.14, 4.2, dt / pas, 0.16)
      pasDeRessort(this.navire, pn * 0.02, 2.1, dt / pas, 0.24)
      pasDeRessort(this.lampe, 0, 3.4, dt / pas, 0.13)
    }
    this.lampe.x = borne(this.lampe.x, -0.016, 0.016)

    if (!la && this.presence < 0.004) this.presence = 0
    if (!la && this.elan < 0.004) this.elan = 0
    // L'eau est calme autour : la fin du balancement ne se voit plus, on l'arrête. (Sinon, un élan qui naît se perdrait.)
    for (const [r, pousse] of [
      [this.bouee, Math.abs(pb) > 0.02],
      [this.navire, Math.abs(pn) > 0.02],
      [this.lampe, la],
    ] as const)
      if (!pousse && Math.abs(r.x) + Math.abs(r.v) < 0.0015) Object.assign(r, { x: 0, v: 0 })
    this.ecrire()
    return this.vivant
  }

  /** Vrai tant qu'il y a quelque chose à peindre ou à amortir. */
  get vivant(): boolean {
    return (
      this.reste > 0 ||
      this.presence > 0 ||
      this.elan > 0 ||
      this.sillage.length + this.ronds.length + this.bulles.length > 0 ||
      [this.bouee, this.navire, this.lampe].some((r) => r.x !== 0 || r.v !== 0)
    )
  }

  /** La main avance dans l'eau : le sillage s'allonge derrière elle. Hors de l'eau, il s'arrête. */
  private creuser(regard: Regard | null, vitesse: number): void {
    const w = regard && surLEau(this.x.x, this.y.x, regard)
    if (!w) return
    const [x, z, d] = w
    const dernier = this.sillage.at(-1)
    const force = lisse(0.03, 0.75, vitesse)
    const avant = this.sillage.at(-2)
    // La tête du sillage suit la main ; on en pose une nouvelle quand elle s'est assez éloignée.
    if (
      dernier &&
      avant &&
      dernier.age < 0.25 &&
      Math.hypot(dernier.x - avant.x, dernier.z - avant.z) < d * 0.035
    )
      Object.assign(dernier, { x, z, d, age: 0, force })
    else {
      // La main revient dans l'eau : le nouveau sillage ne se relie pas à l'ancien.
      if (dernier && dernier.age > 0.25) this.sillage.push({ x, z, d, age: dernier.age, force: 0 })
      this.sillage.push({ x, z, d, age: 0, force })
      this.sillage = this.sillage.slice(-SILLAGE)
    }
  }

  /** La pente de l'eau en un point, sous l'effet du sillage et des ronds : ce que sent ce qui flotte. */
  houle(x: number, z: number): number {
    let pente = 0
    for (const r of this.ronds) {
      const e = r.d * VAGUE * 1.6
      const u = (Math.hypot(x - r.x, z - r.z) - rayonDuRond(r.d, r.age)) / e
      pente +=
        Math.sign(x - r.x || 1) *
        Math.cos(u * 1.6) *
        Math.exp(-u * u * 0.4) *
        resteDuRond(r.age) *
        r.force *
        3
    }
    for (const s of this.sillage) {
      const u = (Math.hypot(x - s.x, z - s.z) - largeurDuSillage(s.d, s.age)) / (s.d * 0.05)
      pente += Math.sign(x - s.x || 1) * Math.exp(-u * u) * resteDuSillage(s.age) * s.force * 0.9
    }
    return borne(pente, -1.4, 1.4)
  }

  private ecrire(): void {
    const r = this.reponse
    r.main = [this.x.x, this.y.x, this.presence, this.elan]
    r.nombres = [this.sillage.length, this.ronds.length, this.bulles.length]
    this.sillage.forEach((t, i) =>
      r.sillage.set([t.x, t.z, largeurDuSillage(t.d, t.age), t.force * resteDuSillage(t.age)], i * 4),
    )
    this.ronds.forEach((t, i) => {
      r.ronds.set([t.x, t.z, rayonDuRond(t.d, t.age), t.force * resteDuRond(t.age)], i * 4)
      r.vagues[i] = t.d * VAGUE
    })
    this.bulles.forEach((t, i) => r.bulles.set([t.x, t.z, t.age, t.force], i * 4))
    r.balance = [this.bouee.x, this.navire.x, this.navire.x * 0.3]
    r.lampe = this.lampe.x
  }
}

const vers = (a: number, b: number, k: number): number => mix(a, b, 1 - Math.exp(-k))
