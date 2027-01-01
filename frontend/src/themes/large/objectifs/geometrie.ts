import type { ObjectifLu } from '../../../api/types'
import { dateCourte, depuisIso } from '../../../commun/format'
import type { SeancePlacee } from '../../../espaces/streetlifting/etatDesSeances'
import { LAMPE } from '../monde/monde'
import type { Point } from '../pieces/torons'

/*
 * Où se posent les choses sous l'eau : la corde descend jusqu'à la lampe, que le
 * monde peint ; les plaques sont à la profondeur de leur valeur ; la drisse des
 * séances court en bas et remonte à la lampe le jour de l'objectif.
 */

export interface Ecran {
  l: number
  h: number
  /** 1 pixel d'un écran de 1920 × 940, comme `--u`. */
  u: number
}

export const ecran = (l: number, h: number): Ecran => ({ l, h, u: Math.min(l / 1920, h / 940) })

/** Le centre de la lampe, là où le monde la peint. */
export const lampe = ({ l, h }: Ecran): Point => [l / 2 + LAMPE.x * h, h / 2 - LAMPE.y * h]

/** Sur la ligne, un repère : sa valeur et ce qu'elle est. */
export interface Repere {
  valeur: number
  quoi: string
}

/** Ce que l'on sait d'un objectif, du plus ancien au plus conseillé. La cible n'y est pas : c'est la lampe. */
export function reperes(o: ObjectifLu): Repere[] {
  const { progression: p, revision: r, calcul: c } = o
  const depart = o.depart_kg ?? (p?.depart_a_preciser ? null : p?.depart_kg) ?? null
  return [
    depart !== null && { valeur: depart, quoi: o.depart_kg == null ? 'ton départ, estimé' : 'ton départ' },
    p && { valeur: p.e1rm_lest_kg, quoi: `max estimé le ${dateCourte(p.le)}` },
    c?.niveau_kg != null && { valeur: c.niveau_kg, quoi: 'ton niveau aujourd’hui' },
    r && { valeur: r.cible_kg, quoi: 'objectif conseillé' },
  ].filter((x) => !!x)
}

/** Le niveau d'où l'on compte ce qui manque : celui d'aujourd'hui, sinon le dernier max estimé. */
export const niveauActuel = (o: ObjectifLu): number | null =>
  o.calcul?.niveau_kg ?? o.progression?.e1rm_lest_kg ?? null

export interface Plaque {
  valeur: number
  quoi: string
  /** Profondeur exacte, sur la corde. */
  y: number
  /** Hauteur du texte, écarté de ses voisins s'il le faut. */
  yTexte: number
}

/**
 * Les plaques le long de la corde. Deux chiffres égaux partagent la leur. Un chiffre au-delà de la cible
 * est plus bas que la lampe. Les textes trop proches s'écartent ; leur plaque reste à sa vraie profondeur.
 */
export function plaques(
  liste: readonly Repere[],
  cible: number,
  { haut, fond, ecart }: { haut: number; fond: number; ecart: number },
): Plaque[] {
  const parValeur = new Map<number, string[]>()
  for (const r of liste) parValeur.set(r.valeur, [...(parValeur.get(r.valeur) ?? []), r.quoi])
  const valeurs = [...parValeur.keys()].sort((a, b) => a - b)
  // La corde commence au plus petit chiffre, et toujours assez loin de la cible pour qu'un kilo reste un kilo.
  const surface = Math.min(cible * 0.8, valeurs[0] ?? cible)
  let auDela = 0
  const posees = valeurs.map((valeur) => {
    const y =
      valeur > cible
        ? fond + ecart * (1.1 + auDela++)
        : fond - ((cible - valeur) / Math.max(cible - surface, 0.001)) * (fond - haut)
    return { valeur, quoi: enumerer(parValeur.get(valeur)!), y, yTexte: y }
  })
  // La lampe porte le plus gros chiffre : on lui laisse sa place, puis on remonte en écartant.
  let limite = fond - ecart * 1.25
  for (const p of posees.filter((x) => x.valeur <= cible).reverse()) {
    p.yTexte = Math.min(p.yTexte, limite)
    limite = p.yTexte - ecart
  }
  // Serrés près de la surface, ils ne montent pas dans la rangée du haut : ils redescendent.
  let plafond = haut
  for (const p of posees) {
    p.yTexte = Math.max(p.yTexte, plafond)
    plafond = p.yTexte + ecart
  }
  return posees
}

function enumerer(mots: string[]): string {
  return mots.length < 2 ? (mots[0] ?? '') : `${mots.slice(0, -1).join(', ')} et ${mots.at(-1)}`
}

export interface PavillonPose extends SeancePlacee {
  cle: string
  bloc: string
  px: number
  py: number
}

const lisse = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/**
 * La drisse des séances : son tracé, et la hauteur du cordage en tout point. Quand la lampe n'est plus au
 * fond, elle file tout droit jusqu'au bord.
 */
export function drisse(e: Ecran, versLaLampe = true): { trace: Point[]; y: (x: number) => number } {
  const [xl, yl] = lampe(e)
  const x0 = e.u * 72
  const base = e.h * 0.845
  const pied = yl + 40 * e.u
  const y = (x: number) => {
    const t = Math.max(-0.1, Math.min(1, (x - x0) / (xl - x0)))
    const creux = base + 16 * e.u * Math.sin(Math.PI * Math.max(0, Math.min(1, t / 0.86)))
    return versLaLampe ? creux + (pied - creux) * lisse(0.76, 1, t) : creux
  }
  const trace: Point[] = []
  for (let i = 0; i <= 80; i++) {
    const x = -30 + (((versLaLampe ? xl : e.l + 30) + 30) * i) / 80
    trace.push([x, y(x)])
  }
  return { trace, y }
}

/** Deux pavillons ne se cachent pas : les voisins trop proches se poussent, tant qu'il y a la place. */
function ecarter(pavillons: PavillonPose[], xl: number, ecart: number): void {
  const rang = [...pavillons].sort((a, b) => a.px - b.px)
  const place = Math.min(ecart, ((rang.at(-1)?.px ?? 0) - (rang[0]?.px ?? 0)) / Math.max(1, rang.length - 1))
  for (let i = 1; i < rang.length; i++) rang[i]!.px = Math.max(rang[i]!.px, rang[i - 1]!.px + place)
  // Le jour de l'objectif reste sous la lampe : s'ils l'ont dépassée, ils refluent vers la gauche.
  let limite = xl
  for (const p of rang.filter((x) => x.px < xl + 60).reverse()) {
    p.px = Math.min(p.px, limite)
    limite = p.px - place
  }
}

/**
 * Pose chaque séance à sa date, de la première (à gauche) au jour de l'objectif (à la lampe). Un programme
 * qui s'arrête longtemps avant garde la place d'être lu : le reste du temps se resserre.
 */
export function poserSeances(
  blocs: readonly { nom: string; id: number; seances: SeancePlacee[] }[],
  dateCible: string,
  aujourdhui: string,
  e: Ecran,
  versLaLampe = true,
): { pavillons: PavillonPose[]; xAujourdhui: number | null } {
  const { y } = drisse(e, versLaLampe)
  const x0 = e.u * 72 + 16 * e.u
  const xl = lampe(e)[0]
  const jour = (iso: string) => depuisIso(iso).getTime()
  const cible = jour(dateCible)
  const dates = blocs.flatMap((b) => b.seances.flatMap((s) => (s.date ? [jour(s.date)] : [])))
  // Un programme entièrement après la date (objectif passé, bloc rattaché plus tard) garde sa propre échelle.
  const memeTemps = dates.some((d) => d <= cible)
  const avant = memeTemps ? dates.filter((d) => d <= cible) : dates
  const debut = Math.min(...avant)
  const fin = Math.max(...avant)
  const apres = Math.max(cible, ...dates)
  const part = !memeTemps || fin >= cible ? 1 : Math.max(0.62, (fin - debut) / (cible - debut))
  const place = (d: number) => {
    if (memeTemps && d > cible)
      return xl + 90 * e.u + ((d - cible) / (apres - cible)) * (e.l - e.u * 130 - xl - 90 * e.u)
    const f =
      d <= fin
        ? fin > debut
          ? ((d - debut) / (fin - debut)) * part
          : 0
        : part + ((d - fin) / (cible - fin)) * (1 - part)
    return x0 + f * (xl - x0)
  }
  const pavillons = blocs.flatMap((b) =>
    b.seances.map((s, i) => {
      const px = s.date ? place(jour(s.date)) : x0 + s.x * 0.82 * (xl - x0)
      return { ...s, cle: `${b.id}-${i}`, bloc: b.nom, px, py: 0 }
    }),
  )
  ecarter(pavillons, xl, Math.max(27, 33 * e.u))
  for (const p of pavillons) p.py = y(p.px)
  const maintenant = jour(aujourdhui)
  const visible = avant.length > 0 && maintenant >= debut && maintenant <= (memeTemps ? cible : fin)
  return { pavillons, xAujourdhui: visible ? place(maintenant) : null }
}
