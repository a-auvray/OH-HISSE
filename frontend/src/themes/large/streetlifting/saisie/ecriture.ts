/**
 * La séance qu'on écrit, sans React. Le formulaire est celui de toute l'appli ; ici on sait en plus ce qui est
 * seulement tracé (proposé par la dernière fois ou par le programme) et ce qui est peint (fait, dit par
 * l'utilisateur). Une valeur qu'on ne connaît pas reste vide : rien n'est inventé.
 */
import type { Exercice, SeanceDuJour } from '../../../../api/types'
import type { Catalogue } from '../../../../espaces/streetlifting/catalogue'
import { cranSuivant } from '../../../../espaces/streetlifting/crans'
import type { DerniereFois, DernierRenfo } from '../../../../espaces/streetlifting/dernieres'
import {
  ajusterBackoffs,
  DUREE_MAX,
  estTenue,
  type Formulaire,
  type Groupe,
  groupeNeuf,
  type LigneRenfo,
  type LigneSerie,
  ligneVide,
  type Module,
  moduleDe,
  nouvelleCle,
  RPE_POSSIBLES,
  topSetEtBackoffs,
} from '../../../../espaces/streetlifting/formulaire'
import { ajouterSerie, retirerSerie } from '../../../../espaces/streetlifting/gestes'
import { kilosHisses } from '../../../../espaces/streetlifting/kilos'

/** Les nombres d'une phrase. Un maintien dit ses secondes (`duree`) à la place de ses répétitions. */
export type Nombre = 'lest' | 'series' | 'reps' | 'duree' | 'effort'
export const SERIES_MAX = 20

export interface Etat {
  formulaire: Formulaire
  /** Ce qui est proposé et pas encore confirmé : `série:reps` (ou ses secondes), `série:lest`, `exercice:series`. */
  traces: ReadonlySet<string>
  /** L'effort proposé pour une série : il ne s'enregistre que confirmé. */
  vises: Readonly<Record<string, string>>
}

/** Une phrase de la séance : un exercice à séries détaillées, ou une isolation comptée en séries. */
export interface Exo {
  cle: string
  module: Module
  exercice: Exercice
  groupe: Groupe | null
  renfo: LigneRenfo | null
}

const INCONNU: Exercice = { id: 0, slug: '', nom: 'Exercice', categorie: 'principal', charge_externe: false }
const cle = (de: string, champ: string) => `${de}:${champ}`
/** Répétitions ou secondes, c'est la même question : elles partagent le même tracé. */
const traceDe = (nombre: Nombre) => (nombre === 'duree' ? 'reps' : nombre)
/** Le nombre de séries n'est pas connu : ni dernière fois, ni programme. */
const SANS = 'sans'

export function exosDe(formulaire: Formulaire, catalogue: Catalogue): Exo[] {
  return [
    ...formulaire.groupes.map((groupe) => ({
      cle: groupe.cle,
      module: moduleDe(groupe, catalogue.categorie(groupe.exercice_id)),
      exercice: catalogue.exercice(groupe.exercice_id) ?? INCONNU,
      groupe,
      renfo: null,
    })),
    ...formulaire.renfo.map((renfo) => ({
      cle: renfo.cle,
      module: 'volume' as const,
      exercice: catalogue.exercice(renfo.exercice_id) ?? INCONNU,
      groupe: null,
      renfo,
    })),
  ]
}

/** Les nombres d'une phrase, dans l'ordre où on les dit. */
export function nombresDe(exo: Exo, serie: string | null): Nombre[] {
  if (exo.renfo) return ['series']
  const fois = quantite(exo, serie)
  const tous: Nombre[] = exo.module === 'test' ? ['lest', fois, 'effort'] : ['lest', 'series', fois, 'effort']
  return tous.filter((n) => !(n === 'series' && serie) && !(n === 'lest' && exo.module === 'poids_de_corps'))
}

/** Les séries dont parle la phrase : celle qu'on a choisie, sinon toutes les séries de travail. */
export function ciblesDe(groupe: Groupe, serie: string | null): LigneSerie[] {
  if (serie) return groupe.series.filter((s) => s.cle === serie)
  const travail = groupe.series.filter((s) => s.typeSerie === 'travail')
  return travail.length ? travail : groupe.series
}

const auPoids = (exo: Exo) => exo.module === 'poids_de_corps'
const chiffre = (texte: string) => Number(texte.replace(',', '.'))
export const ecrire = (n: number) => String(n).replace('.', ',')

/** Ce que compte la phrase : des répétitions, ou les secondes d'un maintien. */
export function quantite(exo: Exo, serie: string | null): 'reps' | 'duree' {
  const s = exo.groupe && ciblesDe(exo.groupe, serie)[0]
  return s && estTenue(exo.groupe!, s) ? 'duree' : 'reps'
}
/** Les répétitions d'une série, ou ses secondes si elle est tenue. */
export const compteDe = (groupe: Groupe, s: LigneSerie): string =>
  estTenue(groupe, s) ? (s.duree ?? '') : s.reps
const valeurDe = (s: LigneSerie, nombre: 'lest' | 'reps' | 'duree'): string => s[nombre] ?? ''

/** Une série est peinte quand ses répétitions (ou ses secondes) et sa charge sont connues et confirmées. */
export const seriePeinte = (etat: Etat, exo: Exo, s: LigneSerie): boolean =>
  compteDe(exo.groupe!, s) !== '' &&
  !etat.traces.has(cle(s.cle, 'reps')) &&
  (auPoids(exo) || (s.lest !== '' && !etat.traces.has(cle(s.cle, 'lest'))))

export interface Lu {
  /** « 20 », « 7 à 8 », « ? » quand on ne sait pas. */
  texte: string
  /** La valeur, ou la plus petite si les séries diffèrent. */
  valeur: number | null
  peint: boolean
}

const RIEN: Lu = { texte: '?', valeur: null, peint: false }

/** Ce que montre un nombre de la phrase. */
export function lire(etat: Etat, exo: Exo, nombre: Nombre, serie: string | null): Lu {
  if (nombre === 'series') {
    const n = exo.renfo ? exo.renfo.series : ciblesDe(exo.groupe!, null).length
    const dites = !!exo.groupe && ciblesDe(exo.groupe, null).every((s) => seriePeinte(etat, exo, s))
    if (etat.traces.has(cle(exo.cle, SANS)) && !dites) return RIEN
    return { texte: String(n), valeur: n, peint: dites || !etat.traces.has(cle(exo.cle, 'series')) }
  }
  if (!exo.groupe) return RIEN
  const cibles = ciblesDe(exo.groupe, serie)
  const dit = (s: LigneSerie) =>
    nombre === 'effort' ? s.rpe || (etat.vises[s.cle] ?? '') : valeurDe(s, nombre)
  const valeurs = cibles
    .map(dit)
    .filter((v) => v !== '')
    .map(chiffre)
    .filter((v) => !Number.isNaN(v))
  if (valeurs.length === 0) return RIEN
  const bas = Math.min(...valeurs)
  const haut = Math.max(...valeurs)
  return {
    texte: bas === haut ? ecrire(bas) : `${ecrire(bas)} à ${ecrire(haut)}`,
    valeur: bas,
    peint: cibles.every((s) =>
      nombre === 'effort'
        ? s.rpe !== ''
        : valeurDe(s, nombre) !== '' && !etat.traces.has(cle(s.cle, traceDe(nombre))),
    ),
  }
}

// --- Écrire ---

/** Ce qu'on peut taper dans un nombre, même pas fini. */
const FRAPPES: Record<Nombre, RegExp> = {
  lest: /^\d{0,3}([.,]\d{0,2})?$/,
  series: /^\d{0,2}$/,
  reps: /^\d{0,3}$/,
  duree: /^\d{0,3}$/,
  effort: /^(\d|10|\d[.,]5?)?$/,
}
export const frappable = (nombre: Nombre, texte: string) => FRAPPES[nombre].test(texte)

/** Ce qu'une frappe veut dire, écrit comme le formulaire l'attend ; `null` si elle n'est pas finie ou impossible. */
export function comprendre(nombre: Nombre, texte: string): string | null {
  if (texte === '' || !frappable(nombre, texte)) return null
  const n = chiffre(texte === ',' || texte === '.' ? '0' : texte)
  if (nombre === 'effort') return RPE_POSSIBLES.includes(n) ? String(n) : null
  if (nombre === 'series') return n >= 1 ? String(Math.min(SERIES_MAX, n)) : null
  if (nombre === 'reps') return n <= 100 ? String(n) : null
  if (nombre === 'duree') return n >= 1 && n <= DUREE_MAX ? String(n) : null
  return n <= 600 ? String(n) : null
}

const sansTraces = (traces: ReadonlySet<string>, cles: string[]): ReadonlySet<string> => {
  if (!cles.some((c) => traces.has(c))) return traces
  const reste = new Set(traces)
  for (const c of cles) reste.delete(c)
  return reste
}

const avecGroupe = (etat: Etat, groupe: Groupe): Etat => ({
  ...etat,
  formulaire: {
    ...etat.formulaire,
    groupes: etat.formulaire.groupes.map((g) => (g.cle === groupe.cle ? groupe : g)),
  },
})

/** Les nouvelles séries d'un exercice sont tracées, ou peintes, comme celle qu'elles recopient. */
function heriter(etat: Etat, avant: Groupe, apres: Groupe): Etat {
  const connues = new Set(avant.series.map((s) => s.cle))
  const traces = new Set(etat.traces)
  const vises = { ...etat.vises }
  apres.series.forEach((s, i) => {
    const source = apres.series[i - 1]
    if (connues.has(s.cle) || !source) return
    for (const c of ['reps', 'lest']) if (traces.has(cle(source.cle, c))) traces.add(cle(s.cle, c))
    const vise = source.rpe || vises[source.cle]
    if (vise) vises[s.cle] = vise
  })
  return { ...avecGroupe(etat, apres), traces, vises }
}

/** Dire l'effort dit que c'est fait : le reste de la phrase est peint avec lui. */
function dejaFait(etat: Etat, exo: Exo, serie: string | null): Etat {
  const series = serie ? ciblesDe(exo.groupe!, serie) : exo.groupe!.series
  return {
    ...etat,
    traces: sansTraces(etat.traces, [
      ...(serie ? [] : [cle(exo.cle, 'series'), cle(exo.cle, SANS)]),
      ...series.flatMap((s) => [cle(s.cle, 'reps'), cle(s.cle, 'lest')]),
    ]),
  }
}

function compterSeries(etat: Etat, exo: Exo, voulu: number): Etat {
  const n = Math.max(1, Math.min(SERIES_MAX, voulu))
  const dites = { ...etat, traces: sansTraces(etat.traces, [cle(exo.cle, 'series'), cle(exo.cle, SANS)]) }
  if (exo.renfo) {
    const renfo = etat.formulaire.renfo.map((r) => (r.cle === exo.cle ? { ...r, series: n } : r))
    return { ...dites, formulaire: { ...etat.formulaire, renfo } }
  }
  const groupe = exo.groupe!
  const comptees = ciblesDe(groupe, null)
  const derniere = comptees.at(-1)
  if (!derniere || n === comptees.length) return dites
  if (n < comptees.length) {
    const partent = new Set(comptees.slice(n).map((s) => s.cle))
    return avecGroupe(dites, { ...groupe, series: groupe.series.filter((s) => !partent.has(s.cle)) })
  }
  const neuves = Array.from({ length: n - comptees.length }, () => ({
    ...ligneVide(derniere),
    typeSerie: derniere.typeSerie,
  }))
  const ici = groupe.series.indexOf(derniere) + 1
  return heriter(dites, groupe, {
    ...groupe,
    series: [...groupe.series.slice(0, ici), ...neuves, ...groupe.series.slice(ici)],
  })
}

/** Écrit une valeur dans la série choisie, ou dans toutes les séries de travail. Ce qu'on écrit est peint. */
export function poser(
  etat: Etat,
  exo: Exo,
  nombre: Nombre,
  valeur: string,
  serie: string | null,
  poidsKg: number | null,
): Etat {
  if (nombre === 'series') return compterSeries(etat, exo, Number(valeur))
  const groupe = exo.groupe
  if (!groupe) return etat
  const cibles = new Set(ciblesDe(groupe, serie).map((s) => s.cle))
  const champ = nombre === 'effort' ? 'rpe' : nombre
  const ecrites = groupe.series.map((s) => (cibles.has(s.cle) ? { ...s, [champ]: valeur } : s))
  const deLaTete = nombre === 'lest' && cibles.has(groupe.series[0]?.cle ?? '')
  const series = deLaTete ? ajusterBackoffs(ecrites, exo.exercice.charge_externe ?? false, poidsKg) : ecrites
  const apres = avecGroupe(etat, { ...groupe, series })
  if (nombre === 'effort') return valeur === '' ? apres : dejaFait(apres, exo, serie)
  return {
    ...apres,
    traces: sansTraces(
      apres.traces,
      [...cibles].map((c) => cle(c, traceDe(nombre))),
    ),
  }
}

/** Garde ce qui est proposé : le tracé devient peint. Ce qui est vide reste vide. */
export function confirmer(etat: Etat, exo: Exo, nombre: Nombre, serie: string | null): Etat {
  if (nombre === 'series')
    return etat.traces.has(cle(exo.cle, SANS))
      ? etat
      : { ...etat, traces: sansTraces(etat.traces, [cle(exo.cle, 'series')]) }
  if (!exo.groupe) return etat
  const cibles = ciblesDe(exo.groupe, serie)
  if (nombre !== 'effort')
    return {
      ...etat,
      traces: sansTraces(
        etat.traces,
        cibles.filter((s) => valeurDe(s, nombre) !== '').map((s) => cle(s.cle, traceDe(nombre))),
      ),
    }
  const vises = new Map(cibles.filter((s) => s.rpe === '').map((s) => [s.cle, etat.vises[s.cle]]))
  if (![...vises.values()].some(Boolean)) return etat
  const series = exo.groupe.series.map((s) => (vises.get(s.cle) ? { ...s, rpe: vises.get(s.cle)! } : s))
  return dejaFait(avecGroupe(etat, { ...exo.groupe, series }), exo, serie)
}

/** Un cran de plus ou de moins. Des séries différentes gardent leurs écarts. */
export function cran(
  etat: Etat,
  exo: Exo,
  nombre: Nombre,
  sens: 1 | -1,
  serie: string | null,
  poidsKg: number | null,
): Etat {
  if (nombre === 'series') {
    const { valeur } = lire(etat, exo, 'series', null)
    return compterSeries(etat, exo, valeur === null ? 1 : valeur + sens)
  }
  if (!exo.groupe) return etat
  const champ = nombre === 'effort' ? 'rpe' : nombre
  return ciblesDe(exo.groupe, serie).reduce((e, s) => {
    const dit = nombre === 'effort' ? s.rpe || (etat.vises[s.cle] ?? '') : valeurDe(s, nombre)
    const prevu = nombre === 'effort' ? s.prevu?.rpe : s.prevu?.[nombre]
    const suivante = cranSuivant(champ, dit, sens, prevu) ?? dit
    const ici = { ...exo, groupe: e.formulaire.groupes.find((g) => g.cle === exo.cle) ?? exo.groupe }
    return poser(e, ici, nombre, suivante, s.cle, poidsKg)
  }, etat)
}

/** Change une série ou l'exercice entier sans toucher à ce qui est tracé ou peint. */
export const modifier = (etat: Etat, exo: Exo, modif: (g: Groupe) => Groupe): Etat =>
  exo.groupe ? avecGroupe(etat, modif(exo.groupe)) : etat

export function uneDePlus(etat: Etat, exo: Exo): Etat {
  if (!exo.groupe || exo.groupe.series.length >= SERIES_MAX * 2) return etat
  const dites = { ...etat, traces: sansTraces(etat.traces, [cle(exo.cle, 'series'), cle(exo.cle, SANS)]) }
  return heriter(dites, exo.groupe, ajouterSerie(exo.groupe))
}

export const uneDeMoins = (etat: Etat, exo: Exo, serie: string): Etat =>
  modifier(etat, exo, (g) => (g.series.length > 1 ? retirerSerie(g, serie) : g))

/** La série dont le chrono note les secondes : celle qu'on a choisie, sinon la première qui reste à faire. */
export function serieAuChrono(etat: Etat, exo: Exo, serie: string | null): LigneSerie | null {
  if (!exo.groupe) return null
  const tenues = ciblesDe(exo.groupe, serie).filter((s) => estTenue(exo.groupe!, s))
  return tenues.find((s) => !seriePeinte(etat, exo, s)) ?? tenues.at(-1) ?? null
}

/** Un échauffement avant les séries de travail, ou un palier avant la tentative d'un test. Sa charge reste à dire. */
export function unPalier(etat: Etat, exo: Exo): { etat: Etat; serie: string } {
  const palier: LigneSerie = { ...ligneVide(), lest: '', typeSerie: 'montee' }
  return {
    serie: palier.cle,
    etat: modifier(etat, exo, (g) => {
      const ici = g.series.findIndex((s) => s.typeSerie !== 'montee')
      const rang = ici < 0 ? g.series.length : ici
      return { ...g, series: [...g.series.slice(0, rang), palier, ...g.series.slice(rang)] }
    }),
  }
}

/** Une série lourde, puis trois plus légères qui ne comptent pas dans le max. */
export function unePuisLegeres(etat: Etat, exo: Exo, poidsKg: number | null): Etat {
  const apres = modifier(etat, exo, (g) => ({
    ...g,
    series: topSetEtBackoffs(g.series, exo.exercice.charge_externe ?? false, poidsKg),
  }))
  const legeres = apres.formulaire.groupes
    .find((g) => g.cle === exo.cle)!
    .series.filter((s) => s.typeSerie === 'backoff')
  // Leur charge est calculée, pas dite : elle est tracée.
  const traces = new Set(sansTraces(apres.traces, [cle(exo.cle, 'series'), cle(exo.cle, SANS)]))
  for (const s of legeres) for (const c of ['reps', 'lest']) traces.add(cle(s.cle, c))
  return { ...apres, traces }
}

export const enlever = (etat: Etat, cles: readonly string[]): Etat => ({
  ...etat,
  formulaire: {
    ...etat.formulaire,
    groupes: etat.formulaire.groupes.filter((g) => !cles.includes(g.cle)),
    renfo: etat.formulaire.renfo.filter((r) => !cles.includes(r.cle)),
  },
})

// --- Proposer ---

/** Tout ce que porte ce formulaire est proposé : la séance du jour, ou une séance prévue. */
export function toutTracer(formulaire: Formulaire): Etat {
  const traces = new Set<string>()
  const vises: Record<string, string> = {}
  for (const g of formulaire.groupes) {
    traces.add(cle(g.cle, 'series'))
    for (const s of g.series) {
      for (const c of ['reps', 'lest']) traces.add(cle(s.cle, c))
      if (s.prevu?.rpe) vises[s.cle] = String(s.prevu.rpe)
    }
  }
  for (const r of formulaire.renfo) traces.add(cle(r.cle, 'series'))
  return { formulaire, traces, vises }
}

/** Une séance enregistrée est un fait : rien n'est tracé, sauf l'effort prévu qu'on n'avait pas noté. */
export function dejaEcrite(formulaire: Formulaire): Etat {
  const vises: Record<string, string> = {}
  for (const g of formulaire.groupes)
    for (const s of g.series) if (s.rpe === '' && s.prevu?.rpe) vises[s.cle] = String(s.prevu.rpe)
  return { formulaire, traces: new Set(), vises }
}

/** Les séries cochées pendant la séance du jour arrivent peintes : elles sont faites. */
export function peindreHissees(etat: Etat, seance: SeanceDuJour, hissees: ReadonlySet<string>): Etat {
  const traces = new Set(etat.traces)
  const pris = new Set<string>()
  seance.propositions.forEach((p, i) => {
    const groupe = etat.formulaire.groupes.find(
      (g) =>
        !pris.has(g.cle) &&
        g.exercice_id === p.exercice_id &&
        g.series.some((s) => s.typeSerie === 'travail' && s.prevu?.reps === p.reps),
    )
    if (!groupe) return
    pris.add(groupe.cle)
    ciblesDe(groupe, null).forEach((s, rang) => {
      if (hissees.has(`${i}-${p.exercice_id}-${rang}`))
        for (const c of ['reps', 'lest'] as const)
          if ((c === 'lest' ? s.lest : compteDe(groupe, s)) !== '') traces.delete(cle(s.cle, c))
    })
  })
  return { ...etat, traces }
}

/** Une phrase neuve, tracée d'après la dernière fois ; sans dernière fois, elle est vide. */
export function proposer(
  etat: Etat,
  module: Module,
  exerciceId: number,
  derniere: DerniereFois | null,
  modele?: { series: number; reps: number },
): { etat: Etat; cle: string } {
  const groupe = groupeNeuf(module, exerciceId, modele?.series ?? 1, modele ? String(modele.reps) : '')
  const vises: Record<string, string> = {}
  const fois = derniere?.groupe.series
  if (fois && !modele) {
    groupe.series = fois.map((s) => {
      const ligne: LigneSerie = { ...ligneVide(), reps: s.reps, lest: s.lest, typeSerie: s.typeSerie }
      if (s.rpe) vises[ligne.cle] = s.rpe
      return ligne
    })
  } else {
    const tete = fois?.find((s) => s.typeSerie === 'travail')
    // Un test est une répétition ; sa montée en charge, elle, ne se devine pas.
    if (module === 'test') groupe.series = [{ ...ligneVide(), reps: '1' }]
    for (const s of groupe.series) s.lest = module === 'poids_de_corps' ? '0' : (tete?.lest ?? '')
  }
  const traces = new Set(etat.traces).add(cle(groupe.cle, 'series'))
  if (!fois && !modele) traces.add(cle(groupe.cle, SANS))
  for (const s of groupe.series) for (const c of ['reps', 'lest']) traces.add(cle(s.cle, c))
  return {
    cle: groupe.cle,
    etat: {
      formulaire: { ...etat.formulaire, groupes: [...etat.formulaire.groupes, groupe] },
      traces,
      vises: { ...etat.vises, ...vises },
    },
  }
}

export function proposerRenfo(
  etat: Etat,
  exerciceId: number,
  derniere: DernierRenfo | null,
): { etat: Etat; cle: string } {
  const ligne = { cle: nouvelleCle(), exercice_id: exerciceId, series: derniere?.series ?? 1 }
  const traces = new Set(etat.traces).add(cle(ligne.cle, 'series'))
  if (!derniere) traces.add(cle(ligne.cle, SANS))
  return {
    cle: ligne.cle,
    etat: { ...etat, formulaire: { ...etat.formulaire, renfo: [...etat.formulaire.renfo, ligne] }, traces },
  }
}

/** Vrai si l'utilisateur a déjà dit quelque chose de cet exercice. */
export const entame = (etat: Etat, exo: Exo): boolean =>
  exo.renfo
    ? !etat.traces.has(cle(exo.cle, 'series'))
    : exo.groupe!.series.some(
        (s) =>
          s.rpe !== '' ||
          s.echec ||
          (compteDe(exo.groupe!, s) !== '' && !etat.traces.has(cle(s.cle, 'reps'))) ||
          (!auPoids(exo) && s.lest !== '' && !etat.traces.has(cle(s.cle, 'lest'))),
      )

// --- Compter, et finir ---

export interface Compte {
  series: number
  reps: number
  kilos: number
  /** Des séries au poids du corps sont comptées sans lui : on ne le connaît pas. */
  sansPoids: boolean
}

/** Ce qui est peint, et rien d'autre. Les kilos suivent la règle du serveur. */
export function compter(etat: Etat, exos: readonly Exo[], poidsKg: number | null): Compte {
  const total: Compte = { series: 0, reps: 0, kilos: 0, sansPoids: false }
  for (const exo of exos) {
    if (exo.renfo) {
      if (lire(etat, exo, 'series', null).peint) total.series += exo.renfo.series
      continue
    }
    for (const s of exo.groupe!.series) {
      // L'échauffement ne compte nulle part : ni dans les séries, ni dans les kilos.
      if (s.typeSerie === 'montee' || !seriePeinte(etat, exo, s)) continue
      // Un maintien compte pour une série, sans répétition ni kilo hissé, comme sur le serveur.
      const reps = estTenue(exo.groupe!, s) ? 0 : Number(s.reps)
      const charge = s.lest === '' ? 0 : chiffre(s.lest)
      const kilos = kilosHisses(reps, charge, exo.exercice, poidsKg)
      total.series += 1
      total.reps += reps
      total.kilos += kilos ?? reps * charge
      total.sansPoids ||= kilos === null
    }
  }
  return { ...total, kilos: Math.round(total.kilos) }
}

export interface Manque {
  exo: Exo
  nombre: Nombre
  serie: string | null
}

/** Le premier nombre sans lequel la séance ne peut pas s'enregistrer. */
export function manqueDe(etat: Etat, exos: readonly Exo[]): Manque | null {
  for (const exo of exos) {
    if (exo.renfo) {
      if (lire(etat, exo, 'series', null).valeur === null) return { exo, nombre: 'series', serie: null }
      continue
    }
    const series = exo.groupe!.series
    for (const quoi of ['lest', 'fois'] as const) {
      if (quoi === 'lest' && auPoids(exo)) continue
      const vide = (s: LigneSerie) => (quoi === 'lest' ? s.lest : compteDe(exo.groupe!, s)) === ''
      const premiere = series.find(vide)
      if (!premiere) continue
      const toutes = ciblesDe(exo.groupe!, null).every(vide)
      return {
        exo,
        nombre: quoi === 'lest' ? 'lest' : quantite(exo, premiere.cle),
        serie: toutes && premiere.typeSerie === 'travail' ? null : premiere.cle,
      }
    }
  }
  return null
}

export interface Reste {
  exo: Exo
  /** Les séries encore tracées. */
  series: string[]
  /** Vrai si rien de cet exercice n'est peint. */
  tout: boolean
}

/** Ce qui est encore tracé : proposé, jamais confirmé. */
export function resteDe(etat: Etat, exos: readonly Exo[]): Reste[] {
  return exos.flatMap((exo): Reste[] => {
    if (exo.renfo) return lire(etat, exo, 'series', null).peint ? [] : [{ exo, series: [], tout: true }]
    const tracees = exo.groupe!.series.filter((s) => !seriePeinte(etat, exo, s))
    if (tracees.length === 0) return []
    return [{ exo, series: tracees.map((s) => s.cle), tout: tracees.length === exo.groupe!.series.length }]
  })
}

export const toutPeindre = (etat: Etat): Etat => ({ ...etat, traces: new Set() })

/** Ce qui est tracé n'a pas été fait : on ne garde que ce qui est peint. */
export function garderLePeint(etat: Etat, reste: readonly Reste[]): Etat {
  const partiels = new Set(reste.filter((r) => !r.tout).flatMap((r) => r.series))
  const apres = enlever(
    etat,
    reste.filter((r) => r.tout).map((r) => r.exo.cle),
  )
  return toutPeindre({
    ...apres,
    formulaire: {
      ...apres.formulaire,
      groupes: apres.formulaire.groupes.map((g) => ({
        ...g,
        series: g.series.filter((s) => !partiels.has(s.cle)),
      })),
    },
  })
}
