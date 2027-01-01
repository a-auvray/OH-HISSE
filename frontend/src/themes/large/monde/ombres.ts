import { mix } from './lumiere'

/*
 * L'ombre portée d'un texte sur le monde : là où il est écrit, et là seulement, la lumière a un plafond (encre
 * claire) ou un plancher (encre sombre). Le reste du ciel garde tout son éclat. Le dessin est dans monde.frag.
 */

/** Une zone de texte dans la fenêtre, en pixels, et son sens : 1 encre claire, -1 encre sombre. */
export interface Zone {
  gauche: number
  haut: number
  droite: number
  bas: number
  sens: 1 | -1
  /** Une ombre plus légère, pour les très grandes lettres ; 1 si rien n'est dit. */
  force?: number
}

/** Autant de zones que le dessin en sait tenir, celles qui s'effacent comprises. */
export const OMBRES_MAX = 20
/** Autant de groupes de textes, d'ordinaire ; la tempête, où chaque texte a son ombre, en demande plus. */
const GROUPES = 6
/** Plus près que cela, deux textes partagent la même ombre. */
const VOISINS = 30

const seTouchent = (a: Zone, b: Zone, ecart: number): boolean =>
  a.sens === b.sens &&
  a.force === b.force &&
  a.gauche - ecart < b.droite &&
  b.gauche - ecart < a.droite &&
  a.haut - ecart < b.bas &&
  b.haut - ecart < a.bas

/**
 * Les textes qui se suivent sur une même ligne, à moins de `ecart` pixels l'un de l'autre. Pour chacun, les numéros
 * de tous ceux de son rang, lui compris ; un rang vide pour ceux qu'on ne compte pas (null).
 */
export function rangees(cadres: readonly (DOMRect | null)[], ecart: number): number[][] {
  const rangs = cadres.map((c, i) => (c ? [i] : []))
  cadres.forEach((a, i) =>
    cadres.slice(0, i).forEach((b, j) => {
      if (!a || !b || rangs[i] === rangs[j]) return
      const commun = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
      const loin = Math.max(a.left, b.left) - Math.min(a.right, b.right)
      if (commun < Math.min(a.height, b.height) * 0.5 || loin > ecart) return
      const ensemble = [...rangs[j]!, ...rangs[i]!].sort((x, y) => x - y)
      for (const k of ensemble) rangs[k] = ensemble
    }),
  )
  return rangs
}

const unir = (a: Zone, b: Zone): Zone => ({
  gauche: Math.min(a.gauche, b.gauche),
  haut: Math.min(a.haut, b.haut),
  droite: Math.max(a.droite, b.droite),
  bas: Math.max(a.bas, b.bas),
  sens: a.sens,
  force: a.force,
})

/** Rassemble les textes voisins, jusqu'à tenir dans `max` zones. */
export function regrouper(zones: readonly Zone[], max = GROUPES): Zone[] {
  let groupes = [...zones]
  for (let ecart = VOISINS; ; ecart *= 1.6) {
    for (let i = 0; i < groupes.length; i++)
      for (let j = i + 1; j < groupes.length; j++)
        if (seTouchent(groupes[i]!, groupes[j]!, ecart)) {
          const union = unir(groupes[i]!, groupes[j]!)
          // Une ombre ne recouvre pas un texte de l'autre encre, tant qu'il reste de la place pour l'éviter.
          if (
            ecart < 400 &&
            groupes.some((g) => g.sens !== union.sens && seTouchent({ ...g, sens: union.sens }, union, 0))
          )
            continue
          groupes[i] = union
          groupes.splice(j, 1)
          i = -1
          break
        }
    if (groupes.length <= max) return groupes
    // Deux encres mêlées partout : on garde les premières plutôt que de tourner sans fin.
    if (ecart > 5000) return (groupes = groupes.slice(0, max))
  }
}

interface Ombre {
  zone: Zone
  force: number
  cible: number
}

const memes = (a: Zone, b: Zone): boolean =>
  a.sens === b.sens &&
  a.force === b.force &&
  Math.abs(a.gauche - b.gauche) +
    Math.abs(a.haut - b.haut) +
    Math.abs(a.droite - b.droite) +
    Math.abs(a.bas - b.bas) <
    24

/** Les ombres en place : elles naissent et s'effacent en douceur, sans jamais sauter. */
export class Ombres {
  private liste: Ombre[] = []
  readonly places = new Float32Array(OMBRES_MAX * 4)
  readonly forces = new Float32Array(OMBRES_MAX)
  nombre = 0

  vouloir(zones: readonly Zone[], max = GROUPES): void {
    for (const o of this.liste) o.cible = 0
    for (const zone of regrouper(zones, max)) {
      const deja = this.liste.find((o) => memes(o.zone, zone))
      if (deja) Object.assign(deja, { zone, cible: 1 })
      else this.liste.push({ zone, force: 0, cible: 1 })
    }
    // Trop de monde : les plus effacées partent.
    if (this.liste.length > OMBRES_MAX)
      this.liste = this.liste.sort((a, b) => b.cible + b.force - a.cible - a.force).slice(0, OMBRES_MAX)
  }

  /** Un pas : `doux` de 0 à 1, la part du chemin à faire ; `presence` : 0 pendant le voyage, 1 arrivé. */
  avancer(doux: number, presence: number, W: number, H: number): void {
    for (const o of this.liste) o.force = mix(o.force, o.cible, doux)
    this.liste = this.liste.filter((o) => o.cible > 0 || o.force > 0.01)
    this.nombre = this.liste.length
    this.liste.forEach(({ zone: z, force }, i) => {
      this.places.set(
        [
          ((z.gauche + z.droite) / 2 - W / 2) / H,
          0.5 - (z.haut + z.bas) / 2 / H,
          (z.droite - z.gauche) / 2 / H,
          (z.bas - z.haut) / 2 / H,
        ],
        i * 4,
      )
      this.forces[i] = force * presence * z.sens * (z.force ?? 1)
    })
  }
}
