import { mix } from './lumiere'

/*
 * La foudre de la tempête : rare, et jamais dangereuse. Un coup, c'est un éclat puis au plus un rappel ; le suivant
 * attend plusieurs secondes. On reste ainsi sous les trois éclats par seconde qui peuvent gêner une personne
 * photosensible (règle 2.3.1 des WCAG).
 */

/** Azimut, graine de la forme, force du trait, lueur dans les nuages. */
export type Foudre = [number, number, number, number]

/** Le temps le plus court entre deux coups, en secondes. */
export const REPIT = 5.5
/** Le rappel : après combien de temps, et sa force. */
const RAPPEL = [0.17, 0.27] as const
const FORCE_RAPPEL = 0.68

interface Coup {
  debut: number
  azimut: number
  graine: number
  /** Un coup sur deux reste dans les nuages : la lueur, sans le trait. */
  trait: boolean
  rappel: number | null
}

/** Un éclat : il monte en trois centièmes, puis s'éteint. */
const eclat = (t: number, fin: number): number =>
  t < 0 ? 0 : t < 0.03 ? t / 0.03 : Math.exp(-(t - 0.03) * fin)

export class Orage {
  private coup: Coup | null = null
  private prochain = 1.6
  private temps = 0
  private readonly alea: () => number

  constructor(alea: () => number = Math.random) {
    this.alea = alea
  }

  /** Un pas de temps ; `cap` : vers où l'on regarde. La foudre tombe dans le champ, à côté du titre. */
  avancer(dt: number, cap = 0): Foudre {
    this.temps += dt
    if (this.temps >= this.prochain) {
      const a = this.alea
      const trait = a() < 0.62
      // Derrière le navire ou du côté de la bouée : le trait ne passe pas sous les petits textes. Une lueur, elle, va partout.
      const cote = !trait ? mix(-0.6, 0.6, a()) : a() < 0.45 ? mix(-0.72, -0.5, a()) : mix(0.62, 0.76, a())
      this.coup = {
        debut: this.temps,
        azimut: cap + cote,
        graine: Math.floor(a() * 900) + 1,
        trait,
        rappel: a() < 0.7 ? mix(...RAPPEL, a()) : null,
      }
      this.prochain = this.temps + REPIT + a() * 8
    }
    const c = this.coup
    if (!c) return [0, 0, 0, 0]
    const t = this.temps - c.debut
    const r = c.rappel === null ? 0 : t - c.rappel
    const suite = (fin: number) => (r > 0 ? FORCE_RAPPEL * eclat(r, fin) : 0)
    const lueur = Math.max(eclat(t, 7), suite(5))
    const trait = c.trait ? Math.max(eclat(t, 6), suite(4.2)) : 0
    if (lueur < 0.003 && t > 1) this.coup = null
    return [c.azimut, c.graine, trait, lueur * (c.trait ? 1 : 0.62)]
  }

  oublier(): void {
    this.coup = null
    this.prochain = this.temps + 1.6
  }
}

/** Animations coupées : l'instant d'un éclair, pris sur le vif, qui ne bouge ni ne clignote. */
export const FIGEE: Foudre = [0.74, 214, 0.9, 0.62]
/** Ce contre quoi un texte doit tenir : la plus forte lueur, juste derrière lui. */
export const AU_PLUS_FORT: Foudre = [0, 1, 0, 1]
export const SANS_FOUDRE: Foudre = [0, 0, 0, 0]
