/**
 * Logique du formulaire de séance, sans React : passage depuis la séance du
 * jour ou une séance enregistrée, et vers ce que l'API attend.
 */
import type { SeanceDuJour, SeanceEcrite, SeanceLue, SeancePrevue, SerieEcrite } from '../../api/types'
import { aujourdhui } from '../../commun/format'

export interface Prevu {
  reps: number
  lest: number | null
  rpe: number
  /** Maintien : les secondes à tenir. */
  duree?: number | null
}

export type Prise = NonNullable<SerieEcrite['prise']>
/** Tractions : le menton passe-t-il la barre ? */
export type Menton = NonNullable<SerieEcrite['menton']>
export type TypeSerie = SerieEcrite['type_serie']
/** Ce qui change la nature d'une série ; null : série normale. */
export type Methode = NonNullable<SerieEcrite['methode']>
/** Les temps d'une séance. Aucun n'est obligatoire. */
export type Module = NonNullable<SerieEcrite['module']>
export const MODULES: readonly Module[] = ['force', 'volume', 'poids_de_corps', 'test']

export interface LigneSerie {
  cle: string
  reps: string
  lest: string
  rpe: string // '' = non renseigné
  echec: boolean
  prise: Prise | null // tractions seulement
  /** Cluster à prises mêlées : une par répétition (`prise` est alors null). Absent : `prise` vaut pour toutes. */
  prises?: (Prise | null)[] | null
  /** Maintien : les secondes tenues, à la place des répétitions (voir `estTenue`). */
  duree?: string | undefined
  menton?: Menton | null
  typeSerie: TypeSerie // « backoff » et « montee » (échauffement) : jamais dans le 1RM ni l'auto-régulation
  prevu: Prevu | null
}

/** Un exercice de renfo : seul le nombre de séries est saisi. */
export interface LigneRenfo {
  cle: string
  exercice_id: number
  series: number
}

export interface Groupe {
  cle: string
  exercice_id: number
  series: LigneSerie[]
  /** null (ou absent) : séance enregistrée avant les modules ; l'écran la range d'après l'exercice. */
  module?: Module | null
  /** Cluster, échelle… : vaut pour toutes les séries de travail de l'exercice. */
  methode?: Methode | null
  /** Secondes de pause tenues à chaque répétition des séries de travail. */
  pause?: number | null
  /** Secondes de repos demandées par le programme : un rappel, rien n'en est enregistré. */
  repos?: number | null
}

/** Un maintien se compte en secondes. Un échauffement ne l'est que s'il a été prévu ainsi. */
export const estTenue = (
  groupe: Pick<Groupe, 'methode'>,
  s: Pick<LigneSerie, 'typeSerie' | 'duree'>,
): boolean => (s.typeSerie === 'montee' ? s.duree !== undefined : groupe.methode === 'maintien')

/** Le menton se juge sur une traction entière : ni tenue, ni demi, ni descente seule, ni échauffement. */
export const porteUnMenton = (groupe: Pick<Groupe, 'methode'>, s: LigneSerie): boolean =>
  s.typeSerie !== 'montee' && !['maintien', 'partielle_haute', 'negative'].includes(groupe.methode ?? '')

export interface Formulaire {
  date: string
  nom: string
  ressenti: number | null
  note: string
  bloc_id: number | null
  rang_modele: number | null
  /** Choisi à la main : ne pas la reconnaître comme une séance prévue. */
  hors_programme?: boolean
  groupes: Groupe[]
  renfo: LigneRenfo[]
}

export const RPE_POSSIBLES = [6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10]

let compteur = 0
export const nouvelleCle = () => `c${++compteur}`

/** Un formulaire relu d'ailleurs garde ses clés : les prochaines viennent après. */
export function reserverCles(formulaire: Formulaire): void {
  const cles = [
    ...formulaire.groupes.flatMap((g) => [g.cle, ...g.series.map((s) => s.cle)]),
    ...formulaire.renfo.map((r) => r.cle),
  ]
  compteur = Math.max(compteur, ...cles.map((c) => Number(c.slice(1)) || 0))
}

/** Vrai dès qu'il y a quelque chose à perdre : rien n'est enregistré tant qu'on n'a pas validé. */
export const estCommencee = (f: Formulaire): boolean =>
  f.groupes.length > 0 || f.renfo.length > 0 || !!(f.nom || f.note || f.ressenti)

export function ligneVide(depuis?: LigneSerie): LigneSerie {
  return {
    cle: nouvelleCle(),
    reps: depuis?.reps ?? '',
    lest: depuis?.lest ?? '0',
    rpe: '',
    echec: false,
    prise: depuis?.prise ?? null, // la prise de la série précédente, sauf si on la change
    prises: depuis?.prises ?? null,
    duree: depuis?.duree,
    typeSerie: 'travail',
    prevu: depuis?.prevu ?? null,
  }
}

export function formulaireVierge(exerciceId?: number): Formulaire {
  return {
    date: aujourdhui(),
    nom: '',
    ressenti: null,
    note: '',
    bloc_id: null,
    rang_modele: null,
    groupes:
      exerciceId === undefined
        ? []
        : [{ cle: nouvelleCle(), exercice_id: exerciceId, series: [ligneVide()] }],
    renfo: [],
  }
}

const versRenfo = (renfo: SeanceDuJour['renfo']): LigneRenfo[] =>
  (renfo ?? []).map((r) => ({ cle: nouvelleCle(), exercice_id: r.exercice_id, series: r.series }))

/**
 * Où ranger une ligne d'une séance de test : le single se tente, le reste est une séance ordinaire. Un maintien
 * ou une demi-traction ne se tente pas : ils ne disent rien du max.
 */
const moduleDuTest = (reps: number, methode: Methode | null | undefined): Module =>
  methode === 'maintien' || methode === 'partielle_haute'
    ? 'force'
    : reps === 1
      ? 'test'
      : reps > 5
        ? 'volume'
        : 'force'

type Palier = NonNullable<SeanceDuJour['echauffement']>[number]
const lignesDuPalier = (p: Palier): LigneSerie[] =>
  Array.from({ length: p.series }, () => ({
    ...ligneVide(),
    reps: p.methode === 'maintien' ? '0' : String(p.reps ?? ''),
    lest: p.charge_kg == null ? '' : String(p.charge_kg),
    prise: p.prise ?? null,
    duree: p.methode === 'maintien' ? String(p.duree_s ?? '') : undefined,
    typeSerie: 'montee' as const,
  }))

/**
 * Range l'échauffement avec son exercice : devant la tentative d'un test, sinon devant ses premières séries.
 * Un échauffement sur un autre exercice ouvre la séance ; l'isolation légère se fait, mais ne se note pas. Une
 * seule tentative est pré-remplie : la suivante dépend de la première, et une charge jamais tentée ne doit pas
 * s'enregistrer comme faite.
 */
function avecMontee(groupes: Groupe[], echauffement: SeanceDuJour['echauffement']): Groupe[] {
  const gardes = groupes.flatMap((g, i) => {
    if (g.module !== 'test') return [g]
    const deja = groupes.slice(0, i).some((x) => x.module === 'test' && x.exercice_id === g.exercice_id)
    return deja ? [] : [{ ...g, series: g.series.slice(0, 1) }]
  })
  const paliers = new Map<number, LigneSerie[]>()
  for (const p of echauffement ?? []) {
    if (p.renfo) continue
    paliers.set(p.exercice_id, [...(paliers.get(p.exercice_id) ?? []), ...lignesDuPalier(p)])
  }
  const avant: Groupe[] = []
  for (const [exercice_id, lignes] of paliers) {
    const siens = gardes.filter((g) => g.exercice_id === exercice_id)
    const hote = siens.find((g) => g.module === 'test') ?? siens[0]
    if (hote) hote.series = [...lignes, ...hote.series]
    else avant.push({ cle: nouvelleCle(), exercice_id, series: lignes })
  }
  return [...avant, ...gardes]
}

/** Le type de la séance prévue l'emporte sur celui du bloc : une séance de volume peut être dans un bloc de force. */
function moduleDeLaSeance(seance: SeanceDuJour, p: SeanceDuJour['propositions'][number]) {
  const type = p.type_seance ?? seance.type_seance
  if (type === 'test') return moduleDuTest(p.reps, p.methode)
  if (type === 'volume' || type === 'force') return type
  return (p.type_bloc ?? seance.bloc?.type) === 'volume' ? 'volume' : 'force'
}

/** Pré-remplit avec la séance proposée : le prévu reste affiché à côté du réalisé. */
export function depuisSeanceDuJour(seance: SeanceDuJour): Formulaire {
  return {
    date: aujourdhui(),
    nom: seance.nom ?? '',
    ressenti: null,
    note: '',
    bloc_id: seance.bloc?.id ?? null,
    rang_modele: seance.bloc?.rang_modele ?? null,
    renfo: versRenfo(seance.renfo),
    groupes: avecMontee(
      seance.propositions.map((p) => {
        const tenue = p.methode === 'maintien'
        const prevu: Prevu = {
          reps: p.reps,
          lest: p.lest_kg ?? null,
          rpe: p.rpe_cible,
          ...(tenue ? { duree: p.duree_s ?? null } : {}),
        }
        return {
          cle: nouvelleCle(),
          exercice_id: p.exercice_id,
          methode: p.methode ?? null,
          pause: p.pause_s ?? null,
          repos: p.repos_s ?? null,
          module: moduleDeLaSeance(seance, p),
          series: Array.from({ length: p.series }, () => ({
            cle: nouvelleCle(),
            reps: String(p.reps),
            lest: p.lest_kg === null || p.lest_kg === undefined ? '' : String(p.lest_kg),
            rpe: '',
            echec: false,
            prise: p.prise ?? null,
            duree: tenue ? String(p.duree_s ?? '') : undefined,
            typeSerie: 'travail' as const,
            prevu,
          })),
        }
      }),
      seance.echauffement,
    ),
  }
}

/** Pré-remplit avec une séance programmée choisie au calendrier, rattachée à son bloc. */
export function depuisPrevue(prevue: SeancePrevue): Formulaire {
  return {
    ...formulaireVierge(),
    nom: '',
    bloc_id: prevue.bloc_id,
    rang_modele: prevue.rang_modele,
    renfo: versRenfo(prevue.renfo),
    groupes: avecMontee(
      prevue.exercices.map((e) => ({
        cle: nouvelleCle(),
        exercice_id: e.exercice_id,
        module: prevue.type_seance === 'test' ? moduleDuTest(e.reps, e.methode) : prevue.type_seance,
        methode: e.methode ?? null,
        pause: e.pause_s ?? null,
        repos: e.repos_s ?? null,
        series: Array.from({ length: e.series }, () => ({
          ...ligneVide(),
          reps: String(e.reps),
          lest: e.charge_kg == null ? '' : String(e.charge_kg),
          prise: e.prise ?? null,
          duree: e.methode === 'maintien' ? String(e.duree_s ?? '') : undefined,
          prevu:
            e.rpe_cible == null && !e.duree_s
              ? null
              : {
                  reps: e.reps,
                  lest: e.charge_kg ?? null,
                  rpe: e.rpe_cible ?? 0,
                  ...(e.methode === 'maintien' ? { duree: e.duree_s ?? null } : {}),
                },
        })),
      })),
      prevue.echauffement,
    ),
  }
}

/** Séance enregistrée → formulaire ; les séries consécutives d'un même exercice sont regroupées. */
export function depuisSeance(seance: SeanceLue): Formulaire {
  const groupes: Groupe[] = []
  for (const s of seance.series) {
    const dernier = groupes.at(-1)
    const ligne: LigneSerie = {
      cle: nouvelleCle(),
      reps: String(s.reps),
      lest: String(s.lest_kg ?? 0),
      rpe: s.rpe === null || s.rpe === undefined ? '' : String(s.rpe),
      echec: s.echec ?? false,
      prise: s.prise ?? null,
      prises: s.prises ?? null,
      duree: s.methode === 'maintien' ? String(s.duree_s ?? '') : undefined,
      menton: s.menton ?? null,
      typeSerie: s.type_serie ?? 'travail',
      prevu:
        s.duree_prevue_s != null
          ? { reps: 1, lest: s.lest_prevu_kg ?? null, rpe: s.rpe_cible ?? 0, duree: s.duree_prevue_s }
          : s.reps_prevues !== null && s.reps_prevues !== undefined
            ? { reps: s.reps_prevues, lest: s.lest_prevu_kg ?? null, rpe: s.rpe_cible ?? 0 }
            : null,
    }
    const module = s.module ?? null
    const montee = ligne.typeSerie === 'montee'
    // Un échauffement peut être tenu sans que l'exercice le soit : il le dit par ses secondes.
    const methode = montee ? null : (s.methode ?? null)
    const pause = montee ? null : (s.pause_s ?? null)
    const suite =
      dernier && dernier.exercice_id === s.exercice_id && (dernier.module ?? null) === module ? dernier : null
    // L'échauffement ouvre l'exercice : ce sont les premières séries de travail qui disent comment il se fait.
    if (suite && !montee && suite.series.every((x) => x.typeSerie === 'montee')) {
      Object.assign(suite, { methode, pause })
      suite.series.push(ligne)
    } else if (
      suite &&
      // Un back-off n'a pas de méthode : il reste avec l'exercice qui le précède.
      (ligne.typeSerie === 'backoff' ||
        ((suite.methode ?? null) === methode && (suite.pause ?? null) === pause))
    )
      suite.series.push(ligne)
    else
      groupes.push({
        cle: nouvelleCle(),
        exercice_id: s.exercice_id,
        module,
        methode,
        pause,
        series: [ligne],
      })
  }
  return {
    date: seance.date,
    nom: seance.nom ?? '',
    ressenti: seance.ressenti ?? null,
    note: seance.note ?? '',
    bloc_id: seance.bloc_id ?? null,
    rang_modele: seance.rang_modele ?? null,
    hors_programme: seance.hors_programme ?? false,
    groupes,
    renfo: (seance.renfo ?? []).map((r) => ({
      cle: nouvelleCle(),
      exercice_id: r.exercice_id,
      series: r.series,
    })),
  }
}

/** Le plus long maintien que le serveur accepte, en secondes. */
export const DUREE_MAX = 600

const decimal = (texte: string) => Number(texte.replace(',', '.'))

/** Formulaire → corps de la requête. Renvoie la liste des problèmes s'il n'est pas complet. */
export function versEcriture(formulaire: Formulaire): SeanceEcrite | string[] {
  const problemes: string[] = []
  const series: SerieEcrite[] = []
  formulaire.groupes.forEach((groupe, g) => {
    groupe.series.forEach((ligne, i) => {
      const position = `Exercice ${g + 1}, série ${i + 1}`
      const tenue = estTenue(groupe, ligne)
      const reps = tenue ? 0 : Number(ligne.reps)
      const duree = tenue && ligne.duree ? Number(ligne.duree) : null
      const lest = ligne.lest.trim() === '' ? 0 : decimal(ligne.lest)
      if (tenue) {
        if (duree === null || !Number.isInteger(duree) || duree < 1 || duree > DUREE_MAX)
          problemes.push(`${position} : secondes tenues manquantes.`)
      } else if (ligne.reps.trim() === '' || !Number.isInteger(reps) || reps < 0) {
        problemes.push(`${position} : nombre de répétitions manquant.`)
      }
      if (Number.isNaN(lest) || lest < 0) problemes.push(`${position} : lest invalide.`)
      const parRep = groupe.methode === 'cluster' && ligne.typeSerie === 'travail' && ligne.prises
      const ecrite = parRep ? rangerPrises(ligne, prisesParRep(ligne)) : ligne
      series.push({
        exercice_id: groupe.exercice_id,
        reps,
        lest_kg: lest,
        rpe: ligne.rpe === '' ? null : Number(ligne.rpe),
        echec: ligne.echec,
        prise: ecrite.prise,
        ...(parRep && ecrite.prises ? { prises: ecrite.prises } : {}),
        type_serie: ligne.typeSerie,
        reps_prevues: tenue ? null : (ligne.prevu?.reps ?? null),
        lest_prevu_kg: ligne.prevu?.lest ?? null,
        rpe_cible: ligne.prevu?.rpe || null,
        ...(groupe.module ? { module: groupe.module } : {}),
        ...(tenue
          ? { methode: 'maintien' as const, duree_s: duree, duree_prevue_s: ligne.prevu?.duree ?? null }
          : groupe.methode && ligne.typeSerie === 'travail'
            ? { methode: groupe.methode }
            : {}),
        ...(groupe.pause && ligne.typeSerie === 'travail' ? { pause_s: groupe.pause } : {}),
        ...(ligne.menton && porteUnMenton(groupe, ligne) ? { menton: ligne.menton } : {}),
      })
    })
  })
  if (series.length === 0 && formulaire.renfo.length === 0) problemes.push('Ajoute au moins une série.')
  if (problemes.length) return problemes
  return {
    date: formulaire.date,
    nom: formulaire.nom.trim() || null,
    ressenti: formulaire.ressenti,
    note: formulaire.note.trim() || null,
    bloc_id: formulaire.bloc_id,
    rang_modele: formulaire.rang_modele,
    ...(formulaire.hors_programme ? { hors_programme: true } : {}),
    series,
    renfo: formulaire.renfo.map((r) => ({ exercice_id: r.exercice_id, series: r.series })),
  }
}

/** La prise de chaque répétition d'un cluster, dans l'ordre ; une répétition ajoutée garde la dernière. */
export function prisesParRep(ligne: LigneSerie): (Prise | null)[] {
  const reps = Number(ligne.reps)
  const nombre = Number.isInteger(reps) && reps > 0 ? Math.min(reps, 20) : 0
  const connues = ligne.prises ?? [ligne.prise]
  return Array.from({ length: nombre }, (_, i) => (i < connues.length ? connues[i] : connues.at(-1)) ?? null)
}

/** Une même prise partout s'écrit une fois, comme pour une série normale. */
function rangerPrises(ligne: LigneSerie, prises: (Prise | null)[]): LigneSerie {
  const premiere = prises[0] ?? null
  return prises.every((p) => p === premiere)
    ? { ...ligne, prise: premiere, prises: null }
    : { ...ligne, prise: null, prises }
}

/**
 * Change la prise d'une répétition d'un cluster. Comme pour la charge, les clusters suivants restés identiques
 * et pas encore faits suivent ; un cluster déjà noté ne bouge pas.
 */
export function changerPriseDeRep(
  series: LigneSerie[],
  cle: string,
  rep: number,
  prise: Prise | null,
): LigneSerie[] {
  const depart = series.findIndex((s) => s.cle === cle)
  const ligne = series[depart]
  if (!ligne) return series
  const avant = prisesParRep(ligne)
  const apres = avant.map((p, i) => (i === rep ? prise : p))
  let suit = true
  return series.map((s, i) => {
    if (i < depart) return s
    if (i === depart) return rangerPrises(s, apres)
    suit =
      suit && s.rpe === '' && !s.echec && s.typeSerie === 'travail' && prisesParRep(s).join() === avant.join()
    return suit ? rangerPrises(s, apres) : s
  })
}

/** Où ranger un exercice quand la séance ne le dit pas (séances d'avant les modules). */
export function moduleDe(groupe: Groupe, categorie: string | undefined): Module {
  return groupe.module ?? (categorie === 'poids_de_corps' ? 'poids_de_corps' : 'force')
}

/**
 * Corriger une valeur la recopie dans les séries suivantes restées identiques et pas encore faites
 * (sans RPE) : on remplit la première, les autres suivent ; une série déjà faite ne bouge plus.
 */
export function recopier(
  series: LigneSerie[],
  cle: string,
  champ: 'reps' | 'lest',
  valeur: string,
): LigneSerie[] {
  const depart = series.findIndex((s) => s.cle === cle)
  const ancienne = series[depart]?.[champ]
  if (ancienne === undefined) return series
  let suit = true
  return series.map((s, i) => {
    if (i < depart) return s
    if (i === depart) return { ...s, [champ]: valeur }
    // La montée en charge change à chaque palier : elle ne se recopie pas, ni vers la tentative.
    suit =
      suit &&
      series[depart]?.typeSerie !== 'montee' &&
      s[champ] === ancienne &&
      s.rpe === '' &&
      s.typeSerie === 'travail'
    return suit ? { ...s, [champ]: valeur } : s
  })
}

/** Modèles de séance : un clic pose les modules, on ajuste ensuite. Volontairement peu nombreux. */
export const MODELES: readonly {
  nom: string
  lignes: readonly { module: Module; slug: string; series: number; reps: number }[]
}[] = [
  {
    nom: 'Force haut du corps',
    lignes: [
      { module: 'force', slug: 'traction', series: 4, reps: 3 },
      { module: 'force', slug: 'dips', series: 4, reps: 5 },
    ],
  },
  {
    nom: 'Développé et soulevé',
    lignes: [
      { module: 'force', slug: 'developpe-couche', series: 4, reps: 5 },
      { module: 'force', slug: 'souleve-de-terre', series: 3, reps: 3 },
    ],
  },
  {
    nom: 'Poids de corps',
    lignes: [
      { module: 'poids_de_corps', slug: 'traction-pdc', series: 5, reps: 5 },
      { module: 'poids_de_corps', slug: 'pompes', series: 4, reps: 12 },
      { module: 'poids_de_corps', slug: 'squat-pdc', series: 3, reps: 15 },
    ],
  },
]

export function groupeNeuf(module: Module, exerciceId: number, series = 3, reps = ''): Groupe {
  if (module === 'test') {
    // Une montée en charge courante : un triple, deux singles, puis la tentative.
    const lignes: [string, TypeSerie][] = [
      ['3', 'montee'],
      ['1', 'montee'],
      ['1', 'montee'],
      ['1', 'travail'],
    ]
    return {
      cle: nouvelleCle(),
      exercice_id: exerciceId,
      module,
      series: lignes.map(([r, typeSerie]) => ({ ...ligneVide(), reps: r, lest: '', typeSerie })),
    }
  }
  return {
    cle: nouvelleCle(),
    exercice_id: exerciceId,
    module,
    series: Array.from({ length: series }, () => ({ ...ligneVide(), reps })),
  }
}

/**
 * Top set + back-off : une série lourde, puis des séries plus légères qui ne comptent ni dans le 1RM ni dans
 * l'auto-régulation. La baisse porte sur la charge totale soulevée (poids du corps compris pour un exercice au
 * lest) : −10 %, un repère courant en force, modifiable à la main.
 */
export const BAISSE_BACKOFF = 0.1
export const SERIES_BACKOFF = 3

/** Charge d'un back-off déduite du top set ; '' quand on ne peut pas la calculer (poids du corps inconnu). */
export function chargeBackoff(top: string, externe: boolean, poidsKg: number | null): string {
  const charge = top.trim() === '' ? NaN : decimal(top)
  if (!Number.isFinite(charge) || charge < 0) return ''
  if (externe) return String(Math.round((charge * (1 - BAISSE_BACKOFF)) / 2.5) * 2.5)
  if (poidsKg === null) return ''
  const lest = (poidsKg + charge) * (1 - BAISSE_BACKOFF) - poidsKg
  return String(Math.max(0, Math.round(lest / 1.25) * 1.25))
}

/** Les séries qui comptent : l'échauffement reste devant, et n'est jamais la série lourde. */
const sansMontee = (series: LigneSerie[]) => series.filter((s) => s.typeSerie !== 'montee')

/** Un groupe « top set » : une série de travail suivie uniquement de back-off. */
export function estUnTopSet(series: LigneSerie[]): boolean {
  const [top, ...suite] = sansMontee(series)
  return top?.typeSerie === 'travail' && suite.length > 0 && suite.every((s) => s.typeSerie === 'backoff')
}

/** Transforme les séries en top set + back-off, à partir des répétitions et de la charge de la première. */
export function topSetEtBackoffs(
  series: LigneSerie[],
  externe: boolean,
  poidsKg: number | null,
): LigneSerie[] {
  const premiere = sansMontee(series)[0] ?? ligneVide()
  const reps = premiere.reps || '3'
  const top: LigneSerie = { ...premiere, reps, typeSerie: 'travail' }
  const backoffs = Array.from({ length: SERIES_BACKOFF }, (): LigneSerie => ({
    ...ligneVide(),
    reps: String(Math.max(Number(reps) || 0, 5)),
    lest: chargeBackoff(top.lest, externe, poidsKg),
    prise: top.prise,
    typeSerie: 'backoff',
  }))
  return [...series.filter((s) => s.typeSerie === 'montee'), top, ...backoffs]
}

/** La charge du top set change : les back-off pas encore faits suivent. */
export function ajusterBackoffs(
  series: LigneSerie[],
  externe: boolean,
  poidsKg: number | null,
): LigneSerie[] {
  const top = sansMontee(series)[0]
  if (!top || !estUnTopSet(series)) return series
  const charge = chargeBackoff(top.lest, externe, poidsKg)
  return series.map((s) =>
    s.typeSerie === 'backoff' && s.rpe === '' && charge !== '' ? { ...s, lest: charge } : s,
  )
}
