/*
 * La mise en page du calendrier du Large, sans React ni navigateur : ce qui s'écrit dans chaque case, sur
 * combien de lignes, et la hauteur de chaque semaine. Un nom n'est jamais coupé au milieu : il passe à la
 * ligne entre deux exercices, puis se serre, puis se résume aux exercices.
 */
import type { PeriodeColoree, SeanceLue, SeancePrevue, TypeSeance } from '../../../../api/types'
import { depuisIso, isoLocal } from '../../../../commun/format'
import { type DuCalendrier, estFaite } from '../../../../espaces/streetlifting/changements'
import { titreDe } from '../../../../espaces/streetlifting/detailDeSeance'
import { type Ruban, rubansDeLaSemaine } from '../../../../espaces/streetlifting/rubans'

export type Etat = 'faite' | NonNullable<SeancePrevue['statut']>

/** Comment un état se dit. */
export const ETATS: Readonly<Record<Etat, string>> = {
  faite: 'faite',
  prevue: 'à venir',
  a_rattraper: 'à rattraper',
  abandonnee: 'abandonnée',
}

/** Une séance, faite ou prévue : le calendrier les écrit de la même main. */
export interface Inscrite {
  cle: string
  date: string
  titre: string
  type: TypeSeance
  etat: Etat
  faite?: SeanceLue
  prevue?: SeancePrevue
}

export const cleFaite = (id: number): string => `s${id}`
export const clePrevue = (p: { bloc_id: number; rang_modele: number }): string =>
  `p${p.bloc_id}-${p.rang_modele}`

export const cleDe = (s: DuCalendrier): string => (estFaite(s) ? cleFaite(s.id) : clePrevue(s))
/** La séance derrière ce qui est inscrit. */
export const seanceDe = (s: Inscrite): DuCalendrier => (s.faite ?? s.prevue)!

/** Tout ce qui est inscrit au mois, jour après jour, le fait avant le prévu. */
export function inscrire(seances: readonly SeanceLue[], planning: readonly SeancePrevue[]): Inscrite[] {
  return [
    ...seances.map((s): Inscrite => ({
      cle: cleFaite(s.id),
      date: s.date,
      titre: titreDe(s),
      type: s.type_seance ?? 'volume',
      etat: 'faite',
      faite: s,
    })),
    ...planning.map((p): Inscrite => ({
      cle: clePrevue(p),
      date: p.date,
      titre: p.titre,
      type: p.type_seance,
      etat: p.statut ?? 'prevue',
      prevue: p,
    })),
  ].sort((a, b) => a.date.localeCompare(b.date))
}

const JOUR_MS = 864e5
export const ecartEnJours = (de: string, a: string): number =>
  Math.round((depuisIso(a).getTime() - depuisIso(de).getTime()) / JOUR_MS)

/** « demain », « dans 6 jours » */
export function dansCombien(jour: string, iso: string): string {
  const n = ecartEnJours(jour, iso)
  if (n === 0) return 'aujourd’hui'
  if (n === 1) return 'demain'
  if (n === -1) return 'hier'
  return n > 0 ? `dans ${n} jours` : `il y a ${-n} jours`
}

/** Les façons d'écrire un nom de séance, de la plus grande à la plus serrée (voir Calendrier.module.css). */
export type Corps = 'large' | 'etroit' | 'petit'
export type Largeur = (texte: string, corps: Corps | 'periode' | 'periodeEtroite') => number

/** « Développé 1×3 + Traction 4×6 · back-off » se coupe au « + », jamais au milieu d'un exercice. */
export const morceaux = (titre: string): string[] =>
  titre.split(' + ').map((x, i) => (i ? '+ ' : '') + x.replaceAll(' · ', ' '))

/** « Traction 3×3 cluster + Dips 4×12 » → « Traction + Dips » */
export const exercicesSeuls = (titre: string): string =>
  titre
    .split(' + ')
    .map((x) => x.replace(/\s+\d+\s*×.*$/u, ''))
    .join(' + ')

/** Coupe entre les mots ce qui ne tient pas sur une ligne. */
function couper(texte: string, tient: (t: string) => boolean): string[] {
  const lignes: string[] = []
  let ligne = ''
  for (const mot of texte.split(' ')) {
    const suite = ligne ? `${ligne} ${mot}` : mot
    // Le « + » ne reste jamais seul en bout de ligne.
    if (ligne && ligne !== '+' && !tient(suite)) {
      lignes.push(ligne)
      ligne = mot
    } else ligne = suite
  }
  return [...lignes, ligne]
}

export interface Ecriture {
  corps: Corps
  lignes: string[]
}

/**
 * La taille des noms, en unités du thème, et ce au-dessous de quoi elle ne descend pas. Elles sont les mêmes
 * dans Registre.module.css. Quand le mois est trop chargé, tout le mois baisse d'un cran, d'une même main.
 */
export const TAILLES = { large: [27, 16], etroit: [24, 15.4] } as const
export const CRANS = [1, 0.88, 0.78] as const
/** Une séance abandonnée s'écrit plus petit que les autres. */
const EN_RETRAIT = 0.8

const taille = (corps: keyof typeof TAILLES, u: number, k: number): number =>
  Math.max(TAILLES[corps][1], TAILLES[corps][0] * u * k)

/** Le nom en entier dans la largeur donnée, `signe` étant la place du signe du type sur la première ligne. */
export function ecrire(
  titre: string,
  dispo: number,
  signe: number,
  largeur: Largeur,
  /** Ce que les grandes lettres demandent de marge en plus. */
  aise = 0,
): Ecriture {
  const parts = morceaux(titre)
  const tient = (corps: Corps) => (t: string, i: number) =>
    largeur(t, corps) <= dispo - (i ? 0 : signe) - (corps === 'large' ? aise : 0)
  if (parts.length === 1 && parts.every(tient('large'))) return { corps: 'large', lignes: parts }
  if (parts.every(tient('etroit'))) return { corps: 'etroit', lignes: parts }
  return {
    corps: 'etroit',
    lignes: parts.flatMap((p) => couper(p, (t) => largeur(t, 'etroit') <= dispo - signe)),
  }
}

/** « Développé couché + Traction » → « Développé + Traction » */
const premiersMots = (titre: string): string =>
  exercicesSeuls(titre)
    .split(' + ')
    .map((x) => x.split(' ')[0])
    .join(' + ')

/** Le même sur une seule ligne, dans une semaine repliée : en entier s'il tient, sinon les exercices. */
export function ecrireSerre(titre: string, dispo: number, signe: number, largeur: Largeur): string {
  const facons = [morceaux(titre).join(' '), exercicesSeuls(titre), premiersMots(titre)]
  return facons.find((t) => largeur(t, 'petit') <= dispo - signe) ?? facons[2]!
}

export interface RubanPose extends Ruban {
  /** Premier jour couvert, de 0 à 6. */
  depart: number
  /** Son nom s'écrit cette semaine-là, et seulement là. */
  nomme: boolean
  /** Le nom ne tient qu'en lettres étroites. */
  etroit: boolean
}

export type Mode = 'grande' | 'serree' | 'repliee'

export interface SemainePosee {
  jours: readonly string[]
  haut: number
  hauteur: number
  /** La hauteur des cases : toute la semaine, ou ce qui reste au-dessus de la fiche. */
  bande: number
  mode: Mode
  rubans: RubanPose[]
}

export interface Disposition {
  semaines: SemainePosee[]
  /** `cran` : la taille du nom, par rapport à la plus grande. */
  ecritures: Map<string, Ecriture & { serre: string; hauteur: number; cran: number }>
  /** La hauteur d'une séance sur une ligne, dans une semaine serrée ou repliée. */
  uneLigne: Record<'serree' | 'repliee', number>
  /** Plus grand que le cadre quand le mois ne peut pas y tenir : il défile alors. */
  total: number
}

export interface Demande {
  grille: readonly (readonly string[])[]
  jour: string
  inscrites: ReadonlyMap<string, Inscrite[]>
  /** La prochaine séance prévue : elle dit aussi dans combien de temps. */
  prochaine: string | null
  periodes: readonly PeriodeColoree[]
  /** La semaine dont la fiche est ouverte, ou -1. */
  ouverte: number
  l: number
  h: number
  u: number
  largeur: Largeur
}

/** Ce qu'une fiche demande pour se lire d'un trait ; au-dessous du plancher, le mois défile plutôt que de l'écraser. */
const FICHE = { aise: 204, plancher: 186 }

export function disposer(d: Demande): Disposition {
  const { u, h: H, largeur } = d
  const marge = 72 * u
  const col = Math.max(0, (d.l - 2 * marge) / 7)
  const dispo = col - (36 + 19 + 9) * u
  const serre = 15 * 1.12

  const plate = Math.max(23, 28 * u)
  const repliee = Math.max(19, 21 * u)
  const ecart = Math.max(3, 4 * u)

  const ecritures: Disposition['ecritures'] = new Map()
  const ecrireTout = (cran: number) => {
    for (const s of [...d.inscrites.values()].flat()) {
      const k = s.etat === 'abandonnee' ? cran * EN_RETRAIT : cran
      // La jauge mesure les noms à leur plus grande taille.
      const auCran: Largeur = (t, corps) =>
        corps === 'large' || corps === 'etroit'
          ? (largeur(t, corps) * taille(corps, u, k)) / taille(corps, u, 1)
          : largeur(t, corps)
      // Le chiffre d'aujourd'hui est plus grand : il prend un peu de la place des noms.
      const place = s.date === d.jour ? dispo - 24 * u : dispo
      const e = ecrire(s.titre, place, taille('large', u, k) * 1.12, auCran, 9 * u)
      const n = e.lignes.length + (s.cle === d.prochaine ? 1 : 0)
      ecritures.set(s.cle, {
        ...e,
        cran: k,
        serre: ecrireSerre(s.titre, place, serre, largeur),
        hauteur:
          n === 1
            ? Math.max(27, 44 * u * k)
            : Math.max(25, 43 * u * k) + (n - 1) * Math.max(18.5, 28.5 * u * k),
      })
    }
  }

  const poses = poserLesNoms(d, col, marge)

  /** Au pied d'un jour : la place du nom s'il passe là, sinon juste le trait. */
  const pied = (rubans: readonly RubanPose[], c: number) =>
    rubans.reduce((t, r) => {
      if (c < r.depart || c >= r.depart + r.jours) return t
      const nom = r.nomme ? largeur(r.periode.libelle, r.etroit ? 'periodeEtroite' : 'periode') + 20 * u : 0
      const sousLeNom = r.nomme && c < r.depart + nom / Math.max(1, col)
      return Math.max(t, r.piste * Math.max(20, 25 * u) + (sousLeNom ? Math.max(25, 31 * u) : 10 * u))
    }, 0)
  const besoin = (i: number, serree: boolean) => {
    const semaine = d.grille[i]!
    const cases = semaine.map((iso, c) => {
      const pile = (d.inscrites.get(iso) ?? []).reduce(
        (t, s) => t + (serree ? plate : ecritures.get(s.cle)!.hauteur) + ecart,
        0,
      )
      // Aujourd'hui, le fanal pend au-dessus du chiffre.
      return Math.max(pile, (iso === d.jour ? 112 : 34) * u) + pied(poses[i]!, c)
    })
    return Math.max(...cases) + 12 * u
  }

  const modes: Mode[] = d.grille.map(() => 'grande')
  /** Au plus grand cran où tout tient ; sinon au plus petit, et il faudra serrer. */
  let besoins: number[] = []
  const auMieux = (tient: () => boolean) => {
    for (const cran of CRANS) {
      ecrireTout(cran)
      besoins = d.grille.map((_, i) => besoin(i, false))
      if (tient()) return
    }
  }
  let hauteurs: number[]
  let bande = 0

  if (d.ouverte >= 0) {
    hauteurs = d.grille.map((semaine, i) => {
      if (i === d.ouverte) return 0
      modes[i] = 'repliee'
      const pile = Math.max(...semaine.map((iso) => d.inscrites.get(iso)?.length ?? 0))
      return Math.max(repliee + 9, pile * (repliee + 2) + 7)
    })
    const reste = H - hauteurs.reduce((x, y) => x + y, 0)
    auMieux(() => reste - besoins[d.ouverte]! - 9 * u >= FICHE.aise)
    bande = besoins[d.ouverte]! + 9 * u
    if (reste - bande < FICHE.aise) {
      modes[d.ouverte] = 'serree'
      bande = Math.min(bande, besoin(d.ouverte, true) + 3 * u)
    }
    hauteurs[d.ouverte] = Math.max(reste, bande + FICHE.plancher)
  } else {
    // Trop de monde : seules les semaines les plus chargées se serrent, chaque nom sur une ligne.
    const somme = () => besoins.reduce((x, y) => x + y, 0)
    auMieux(() => somme() <= H)
    while (somme() > H && modes.includes('grande')) {
      const i = besoins.reduce(
        (m, b, k) => (modes[k] !== 'grande' || (m >= 0 && besoins[m]! >= b) ? m : k),
        -1,
      )
      modes[i] = 'serree'
      besoins[i] = besoin(i, true)
    }
    // Les semaines visent la même hauteur ; celle d'aujourd'hui, un peu plus.
    const poids = d.grille.map((s) => (s.includes(d.jour) ? 1.32 : 1))
    let t = H / poids.reduce((x, y) => x + y, 0)
    for (let k = 0; k < 40; k++) {
      const total = besoins.reduce((x, b, i) => x + Math.max(b, t * poids[i]!), 0)
      t = Math.max(0, t - (total - H) / d.grille.length)
    }
    hauteurs = besoins.map((b, i) => Math.max(b, t * poids[i]!))
  }

  let haut = 0
  const semaines = d.grille.map((jours, i): SemainePosee => {
    const hauteur = hauteurs[i]!
    const s = {
      jours,
      haut,
      hauteur,
      bande: i === d.ouverte ? bande : hauteur,
      mode: modes[i]!,
      rubans: poses[i]!,
    }
    haut += hauteur
    return s
  })
  return { semaines, ecritures, uneLigne: { serree: plate, repliee }, total: Math.max(H, haut) }
}

/**
 * Où s'écrit le nom de chaque période : une seule fois, dès sa première semaine s'il y tient, au besoin en
 * lettres étroites ; sinon là où elle a le plus de place.
 */
function poserLesNoms(d: Demande, col: number, marge: number): RubanPose[][] {
  const poses = d.grille.map((semaine) =>
    rubansDeLaSemaine(d.periodes, semaine).map((r): RubanPose => ({
      ...r,
      depart: semaine.indexOf(r.de),
      nomme: false,
      etroit: false,
    })),
  )
  for (const p of d.periodes) {
    const bouts = poses.flat().filter((r) => r.periode === p)
    if (!bouts.length || !p.libelle) continue
    // Un ruban qui continue va jusqu'au bord de l'écran : le nom peut aller aussi loin que le bord de page.
    const place = (r: RubanPose) =>
      r.jours * col - (r.finit ? 24 * d.u : 0) - 10 * d.u - (r.finit ? 0 : 4) + (r.finit ? 0 : marge * 0.7)
    const tient = (corps: 'periode' | 'periodeEtroite') => (r: RubanPose) =>
      d.largeur(p.libelle, corps) <= place(r)
    const premier = bouts[0]!
    const choisi =
      (tient('periodeEtroite')(premier) ? premier : null) ??
      bouts.find(tient('periodeEtroite')) ??
      bouts.toSorted((a, b) => place(b) - place(a))[0]!
    choisi.nomme = true
    choisi.etroit = !tient('periode')(choisi)
  }
  return poses
}

/**
 * Les premiers jours sans séance à partir d'aujourd'hui : ceux où décaler se fait d'un seul geste. Hors du
 * mois lu, on ne sait pas ce qui est pris : seuls aujourd'hui et demain se proposent, l'appli préviendra.
 */
export function joursLibres(
  jour: string,
  inscrites: ReadonlyMap<string, readonly Inscrite[]>,
  sauf: string,
  lu: { debut: string; fin: string },
  combien = 4,
): string[] {
  const libres: string[] = []
  const d = depuisIso(jour)
  for (let i = 0; i < 28 && libres.length < combien; i++, d.setDate(d.getDate() + 1)) {
    const iso = isoLocal(d)
    const connu = iso >= lu.debut && iso <= lu.fin
    const pris = (inscrites.get(iso) ?? []).some((s) => s.etat !== 'abandonnee')
    if (iso !== sauf && !pris && (connu || i < 2)) libres.push(iso)
  }
  return libres
}
