import type { Conditions, Niveau } from '../../../api/types'
import { heureCourte } from '../../../espaces/marine/titre'

/*
 * Lire la mer à n'importe quelle heure de la prévision, sans React : la courbe
 * de marée, les mesures entre deux heures, et jusqu'à quand la mer est verte.
 */

export const HEURE = 36e5
export const ms = (iso: string): number => new Date(iso).getTime()

type Ligne = Conditions['heures'][number]

// ---------- écrire l'heure ----------

/** « 9h » → « 9 h », « 10h30 » → « 10 h 30 » : les heures comme le reste du Large les écrit. */
export const espacer = (texte: string): string =>
  texte.replace(
    /(\d)h(\d\d)?(?!\p{L})/gu,
    (_, a: string, b?: string) => `${a}\u00a0h${b ? `\u00a0${b}` : ''}`,
  )

export const ecrireHeure = (instant: number): string => espacer(heureCourte(new Date(instant).toISOString()))

const JOUR = new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris' })
const NOM_JOUR = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', timeZone: 'Europe/Paris' })

/** « aujourd’hui », « demain », ou le nom du jour. */
export function nomDuJour(instant: number, maintenant: number): string {
  const jour = JOUR.format(instant)
  if (jour === JOUR.format(maintenant)) return 'aujourd’hui'
  if (jour === JOUR.format(maintenant + 24 * HEURE)) return 'demain'
  return NOM_JOUR.format(instant)
}

export const memeJour = (a: number, b: number): boolean => JOUR.format(a) === JOUR.format(b)

/** « 5 h », « 1 h 20 », « 40 min ». */
export function ecrireDuree(millisecondes: number): string {
  const minutes = Math.max(0, Math.round(millisecondes / 6e4))
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h === 0) return `${m}\u00a0min`
  return m === 0 ? `${h}\u00a0h` : `${h}\u00a0h\u00a0${String(m).padStart(2, '0')}`
}

// ---------- la courbe de marée ----------

export interface PointMaree {
  t: number
  h: number
  /** Pente de la courbe en ce point (mètres par milliseconde). */
  p: number
}

/**
 * Les hauteurs heure par heure et les marées extrêmes, reliées par une courbe lisse qui ne dépasse
 * jamais ses points (interpolation monotone) : ni fausse pleine mer, ni faux creux.
 */
export function courbeDeMaree(conditions: Conditions): PointMaree[] {
  const points = new Map<number, number>()
  for (const l of conditions.heures) if (l.hauteur_eau_m != null) points.set(ms(l.instant), l.hauteur_eau_m)
  for (const m of conditions.marees) points.set(ms(m.instant), m.hauteur_m)
  const tries = [...points].sort(([a], [b]) => a - b).map(([t, h]) => ({ t, h, p: 0 }))
  const pentes = tries.slice(1).map((b, i) => (b.h - tries[i]!.h) / (b.t - tries[i]!.t))
  tries.forEach((point, i) => {
    const avant = pentes[i - 1]
    const apres = pentes[i]
    if (avant === undefined || apres === undefined || avant * apres <= 0) return
    point.p = (2 * avant * apres) / (avant + apres)
  })
  return tries
}

/** La hauteur d'eau à un instant, sur cette même courbe. */
export function hauteurA(courbe: readonly PointMaree[], t: number): number | null {
  const premier = courbe[0]
  const dernier = courbe.at(-1)
  if (!premier || !dernier) return null
  if (t <= premier.t) return premier.h
  if (t >= dernier.t) return dernier.h
  let bas = 0
  let haut = courbe.length - 1
  while (haut - bas > 1) {
    const milieu = (bas + haut) >> 1
    if (courbe[milieu]!.t <= t) bas = milieu
    else haut = milieu
  }
  const a = courbe[bas]!
  const b = courbe[haut]!
  const d = b.t - a.t
  const x = (t - a.t) / d
  return (
    a.h * (1 + 2 * x) * (1 - x) ** 2 +
    a.p * d * x * (1 - x) ** 2 +
    b.h * x ** 2 * (3 - 2 * x) +
    b.p * d * x ** 2 * (x - 1)
  )
}

// ---------- les mesures à un instant ----------

export interface Lecture {
  instant: number
  /** Vrai quand on lit l'instant présent, relevé par la météo et non prévu. */
  maintenant: boolean
  danger: Niveau
  hauteur: number | null
  tendance: 'montante' | 'descendante' | 'etale' | null
  distance: number | null
  vent: number | null
  rafales: number | null
  ventDe: number | null
  air: number | null
  ressenti: number | null
  eau: number | null
  vagues: number | null
  vaguesDe: number | null
  periode: number | null
  houle: number | null
  courant: number | null
  courantVers: number | null
  ciel: number | null
  nuages: number | null
  pluie: number | null
  nuit: boolean
}

/** Le rang de la ligne en cours : la dernière heure commencée. */
export function rangEnCours(heures: readonly Ligne[], instant: number): number {
  let rang = 0
  heures.forEach((l, i) => {
    if (ms(l.instant) <= instant) rang = i
  })
  return rang
}

export function faitNuit(conditions: Conditions, instant: number): boolean {
  const jour = conditions.soleil.find((s) => memeJour(ms(s.lever), instant))
  return jour !== undefined && (instant < ms(jour.lever) || instant >= ms(jour.coucher))
}

const n = (v: number | null | undefined): number | null => v ?? null

/**
 * Ce qu'on lit à l'heure choisie. Maintenant : le relevé, avec ses raisons. Plus tard : la prévision,
 * et entre deux heures, un point entre les deux. Ce que la prévision ne donne pas reste inconnu.
 */
export function lireA(
  conditions: Conditions,
  courbe: readonly PointMaree[],
  instant: number | null,
): Lecture {
  const m = conditions.maintenant
  const ligne = conditions.heures[0]
  if (instant === null || !ligne) {
    const t = ms(m.instant)
    return {
      instant: t,
      maintenant: true,
      danger: conditions.danger.niveau,
      hauteur: n(m.hauteur_eau_m),
      tendance: m.tendance ?? null,
      distance: n(m.distance_eau_m),
      vent: n(m.vent_kmh),
      rafales: n(m.rafales_kmh),
      ventDe: n(m.vent_direction_deg),
      air: n(m.air_c),
      ressenti: n(m.ressenti_c),
      eau: n(m.eau_c),
      vagues: n(m.vagues_m),
      vaguesDe: n(m.vagues_direction_deg),
      periode: n(m.periode_s),
      houle: n(m.houle_m),
      courant: n(m.courant_kmh),
      courantVers: n(m.courant_direction_deg),
      ciel: n(m.code_meteo),
      nuages: n(m.nuages_pct),
      pluie: null,
      nuit: faitNuit(conditions, t),
    }
  }
  const rang = rangEnCours(conditions.heures, instant)
  const a = conditions.heures[rang]!
  const b = conditions.heures[rang + 1]
  const x = b ? Math.min(1, Math.max(0, (instant - ms(a.instant)) / (ms(b.instant) - ms(a.instant)))) : 0
  const entre = (champ: ChampMesure): number | null => {
    const de = a[champ]
    const vers = b?.[champ]
    return de == null ? null : vers == null ? de : de + (vers - de) * x
  }
  const cap = (champ: 'vent_direction_deg' | 'courant_direction_deg'): number | null => {
    const de = a[champ]
    const vers = b?.[champ]
    // On tourne par le plus court chemin : de 350° à 10°, on passe par le nord.
    return de == null ? null : vers == null ? de : (de + (((vers - de + 540) % 360) - 180) * x + 360) % 360
  }
  const prochaine = conditions.marees.find((mer) => ms(mer.instant) > instant)
  const auCreneau = x === 0
  return {
    instant,
    maintenant: false,
    danger: a.danger,
    hauteur: (auCreneau ? n(a.hauteur_eau_m) : null) ?? hauteurA(courbe, instant),
    tendance: prochaine ? (prochaine.type === 'PM' ? 'montante' : 'descendante') : null,
    distance: entre('distance_eau_m'),
    vent: entre('vent_kmh'),
    rafales: entre('rafales_kmh'),
    ventDe: cap('vent_direction_deg'),
    air: entre('air_c'),
    ressenti: null,
    eau: entre('eau_c') ?? n(m.eau_c),
    vagues: entre('vagues_m'),
    vaguesDe: null,
    periode: null,
    houle: null,
    courant: entre('courant_kmh'),
    courantVers: cap('courant_direction_deg'),
    ciel: n(a.code_meteo),
    nuages: entre('nuages_pct'),
    pluie: entre('pluie_pct'),
    nuit: faitNuit(conditions, instant),
  }
}

type ChampMesure =
  | 'distance_eau_m'
  | 'vent_kmh'
  | 'rafales_kmh'
  | 'air_c'
  | 'eau_c'
  | 'vagues_m'
  | 'courant_kmh'
  | 'nuages_pct'
  | 'pluie_pct'

// ---------- jusqu'à quand ----------

export interface Fenetre {
  debut: number
  /** Null : la mer reste verte jusqu'au bout de la prévision. */
  fin: number | null
}

/**
 * La plage verte où l'on se trouve à cet instant ou, sinon, la prochaine. Null : plus rien de vert dans la
 * prévision.
 */
export function fenetreVerte(heures: readonly Ligne[], instant: number, niveau: Niveau): Fenetre | null {
  if (heures.length === 0) return null
  let debut = rangEnCours(heures, instant)
  if (niveau === 'vert') {
    while (debut > 0 && heures[debut - 1]!.danger === 'vert') debut--
  } else {
    debut++
    while (debut < heures.length && heures[debut]!.danger !== 'vert') debut++
    if (debut >= heures.length) return null
  }
  let fin = niveau === 'vert' ? rangEnCours(heures, instant) + 1 : debut + 1
  while (fin < heures.length && heures[fin]!.danger === 'vert') fin++
  const derniere = heures[fin]
  return { debut: ms(heures[debut]!.instant), fin: derniere ? ms(derniere.instant) : null }
}

/** La même chose en une phrase. */
export function direFenetre(f: Fenetre | null, niveau: Niveau, instant: number, maintenant: number): string {
  if (!f) return 'Rien de vert d’ici la fin de la prévision.'
  const jour = memeJour(f.debut, instant) ? '' : `${nomDuJour(f.debut, maintenant)} `
  if (niveau === 'vert') {
    if (f.fin === null) return 'Vert jusqu’à la fin de la prévision.'
    const suite = memeJour(f.fin, instant) ? '' : ` ${nomDuJour(f.fin, maintenant)}`
    return `Vert jusqu’à ${ecrireHeure(f.fin)}${suite}, encore ${ecrireDuree(f.fin - instant)}.`
  }
  if (f.fin === null) return `Vert à partir de ${jour}${ecrireHeure(f.debut)}.`
  return `Vert ${jour}de ${ecrireHeure(f.debut)} à ${ecrireHeure(f.fin)}, soit ${ecrireDuree(f.fin - f.debut)}.`
}

// ---------- pour le monde ----------

/**
 * La météo telle que le monde la peint. Il prend la ligne la plus proche d'un instant : à 8 h 40, il
 * allumerait déjà la bouée comme à 9 h. On ajoute donc une ligne juste avant chaque heure, et le relevé
 * de maintenant : le feu change à l'heure pile, comme les chiffres.
 */
export function pourLeMonde(conditions: Conditions): Conditions {
  const heures: Ligne[] = []
  conditions.heures.forEach((a, i) => {
    const b = conditions.heures[i + 1]
    heures.push(a)
    if (!b) return
    heures.push({
      ...a,
      instant: new Date(ms(b.instant) - 6e4).toISOString(),
      nuages_pct: b.nuages_pct ?? a.nuages_pct,
      vagues_m: b.vagues_m ?? a.vagues_m,
    })
  })
  const m = conditions.maintenant
  const releve = heures.findIndex((l) => ms(l.instant) > ms(m.instant))
  const voisine = heures[Math.max(0, releve - 1)]
  if (voisine && releve > 0)
    heures.splice(releve, 0, {
      ...voisine,
      instant: m.instant,
      danger: conditions.danger.niveau,
      nuages_pct: m.nuages_pct ?? voisine.nuages_pct,
      vagues_m: m.vagues_m ?? voisine.vagues_m,
    })
  return { ...conditions, heures }
}
