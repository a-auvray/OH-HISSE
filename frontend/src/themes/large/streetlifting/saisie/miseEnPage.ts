/** La phrase, en morceaux : ce qu'on écrit, à quelle taille, et ce qui tient dans la largeur. Sans React. */
import { DUREE_MAX, RPE_POSSIBLES } from '../../../../espaces/streetlifting/formulaire'
import { toiser } from '../../pieces/rouleau'
import { type Etat, type Exo, lire, type Lu, type Nombre, quantite } from './ecriture'
import { autour, DITES, nomCourt, nomDuModule, pluriel, rangDe, signer } from './mots'

export interface Morceau {
  /** Le même morceau d'un rendu à l'autre : il glisse à sa nouvelle place. */
  cle: string
  texte: string
  /** Sa taille, en fraction de celle des nombres. */
  taille: number
  /** L'espace après lui, en fraction du corps des mots. */
  apres: number
  teinte?: boolean
  nombre?: Nombre
  lu?: Lu
  ouvre?: 'nom' | 'methode'
}

const MOT = 0.5

/** Les deux lignes d'une phrase. Active, ses nombres sont deux fois plus grands que ses mots. */
export function morceauxDe(
  etat: Etat,
  exo: Exo,
  actif: boolean,
  serie: string | null,
): [Morceau[], Morceau[]] {
  const mot = actif ? MOT : 1
  const mots = (cle: string, texte: string, apres = 0.25, plus: Partial<Morceau> = {}): Morceau => ({
    cle: `${exo.cle}-${cle}`,
    texte,
    taille: mot,
    apres,
    ...plus,
  })
  const chiffre = (nombre: Nombre, apres = 0.25): Morceau => {
    const lu = lire(etat, exo, nombre, serie)
    const texte = nombre === 'lest' ? signer(lu.texte, exo.exercice) : lu.texte
    return { cle: `${exo.cle}-${nombre}`, texte, taille: 1, apres, nombre, lu }
  }
  const nom = nomCourt(exo.exercice)
  const sansCharge = !!exo.renfo || exo.module === 'poids_de_corps'
  const haut = [
    mots('type', nomDuModule(exo.module), 0.25, { teinte: true }),
    mots('nom', nom, sansCharge ? 0 : 0.25, { ouvre: 'nom' }),
    ...(sansCharge ? [mots('v0', ',')] : [chiffre('lest', 0.14), mots('kg', 'kg,')]),
  ]
  if (exo.renfo) {
    const n = chiffre('series')
    return [haut, [n, mots('fois', n.lu?.valeur === 1 ? 'série' : 'séries', 0)]]
  }
  const groupe = exo.groupe!
  const { montees, legeres } = autour(groupe)
  const bas: Morceau[] = []
  if (serie) bas.push(mots('rang', `${rangDe(groupe, serie)} :`))
  else if (exo.module === 'test')
    bas.push(mots('rang', montees ? `${pluriel(montees, 'montée')} puis` : 'pour'))
  else bas.push(chiffre('series'), mots('fois', 'fois'))
  const fois = quantite(exo, serie)
  // Au repos, un effort qu'on n'a pas noté ne s'écrit pas, sauf s'il attend encore.
  const effort = chiffre('effort', 0.3)
  const avecEffort = actif || effort.lu?.peint || !lire(etat, exo, fois, null).peint
  // Une virgule colle au nombre ; un mot, non.
  const colle = avecEffort ? 0.02 : 0.25
  if (fois === 'duree') bas.push(chiffre('duree', 0.14), mots('s', 's', colle))
  else bas.push(chiffre('reps', colle))
  if (avecEffort) bas.push(mots('v1', ','), mots('mot-effort', 'effort'), effort)
  const petit = actif ? 0.32 : 1
  if (groupe.methode && !serie)
    bas.push(mots('methode', DITES[groupe.methode].dite, 0.3, { taille: petit, ouvre: 'methode' }))
  if (actif && montees && !serie && exo.module !== 'test')
    bas.push(mots('montees', `après ${pluriel(montees, 'échauffement')}`, 0.3, { taille: petit }))
  if (legeres && !serie)
    bas.push(mots('legeres', `puis ${legeres} plus légère${legeres > 1 ? 's' : ''}`, 0, { taille: petit }))
  return [haut, bas]
}

export const largeurDe = (morceaux: Morceau[], corps: number, mot: number) =>
  morceaux.reduce((n, m) => n + (toiser(m.texte, corps * m.taille) * m.taille + m.apres * mot) * corps, 0)

/** Une phrase trop longue se resserre pour tenir dans sa place : elle ne passe pas à la ligne. */
export function resserrer(morceaux: Morceau[], corps: number, mot: number, place: number): number {
  let c = corps
  // Resserrée, la lettre prend un peu plus de place : on vérifie.
  for (let i = 0; i < 4; i++) {
    const large = largeurDe(morceaux, c, mot)
    if (large <= place) break
    c *= (place / large) * 0.997
  }
  return c
}

/** La hauteur d'une ligne, en fraction du corps : sans grand nombre, elle se resserre. */
export const hautDe = (ligne: Morceau[]) => (ligne.some((m) => m.nombre) ? 0.93 : 0.62)

/** L'unité du thème : un pixel d'un écran de 1920 × 940. */
export const unite = () => Math.min(window.innerWidth / 1920, window.innerHeight / 940)

export interface Taille {
  large: number
  haut: number
}

/** Ce que prennent les cases des séries, à droite de la phrase. */
export const largeurDesSeries = (n: number) => Math.min(704, n * 160 + 64)
/** La colonne de droite, quand les repères et les séries ne tiennent pas à côté de la phrase. */
export const COLONNE = 740
/** Au-delà, les phrases au repos se rangent sur deux colonnes. */
export const COLONNES = 6

/** La taille des nombres de la phrase active, et celle des phrases au repos. */
export function corpsDeLaPhrase(
  { large, haut }: Taille,
  u: number,
  lignes: [Morceau[], Morceau[]],
  exo: Exo,
  avant: number,
  apres: number,
  /** La largeur laissée par la colonne de droite, s'il y en a une. */
  place?: number,
): { grand: number; petit: number } {
  const n = avant + apres + 1
  const deux = n > COLONNES
  const petit = deux ? Math.max(20, 34 * u) : Math.max(20, Math.min(60, 60 - (n - 2) * 6) * u)
  const rangs = deux ? Math.ceil(avant / 2) + Math.ceil(apres / 2) : avant + apres
  const reste = rangs * (petit + 18 * u) + Math.max(40, 70 * u) + Math.max(50, 74 * u) + 58 * u
  const pas = lignes.reduce((h, l) => h + hautDe(l), 0)
  const corps = Math.max(86 * u, Math.min((n > 1 ? 280 : 310) * u, (haut - reste) / pas))
  const places = place
    ? [place, place]
    : [
        Math.min(large - 60 * u, 1130 * u),
        exo.renfo ? large : large - (largeurDesSeries(exo.groupe!.series.length) + 50) * u,
      ]
  return { grand: Math.min(...lignes.map((l, i) => resserrer(l, corps, MOT, places[i] ?? large))), petit }
}

/** La taille des grands mots du choix : chaque rang va d'un bord à l'autre de la coque, si la hauteur le permet. */
export function corpsDuChoix({ large, haut }: Taille, u: number, rangs: string[][]): number[] {
  const libre = haut - Math.max(40, 58 * u)
  const dit = Math.max(26, 42 * u)
  const pleins = rangs.map(
    (l) => (large * 0.992) / (l.reduce((n, mot) => n + toiser(mot), 0) + 0.18 * (l.length - 1)),
  )
  if (pleins.length < 2) return pleins.map((c) => Math.min(c, (libre - dit * 2) / 0.8, 420 * u))
  const [a = 0, b = 0] = pleins
  const second = Math.min(b, (libre * 0.41 - dit) / 0.78)
  return [Math.min(a, (libre - second * 0.78 - dit * 2 - 52 * u) / 0.77), second]
}

const suite = (n: number, de: number, pas = 1) => Array.from({ length: n }, (_, i) => de + i * pas)

/** Les graduations autour d'une valeur. */
export function graduations(nombre: Nombre, valeur: number | null, charge = 23): number[] {
  const v = valeur ?? 0
  if (nombre === 'effort') return [...RPE_POSSIBLES]
  if (nombre === 'series') return suite(v > 10 ? 20 : 10, 1)
  if (nombre === 'reps' || nombre === 'duree')
    return suite(20, v > 16 ? Math.min((nombre === 'duree' ? DUREE_MAX : 100) - 19, v - 12) : 1)
  return suite(charge, v > 45 ? Math.round((v - 27.5) / 5) * 5 : 0, 2.5)
}
