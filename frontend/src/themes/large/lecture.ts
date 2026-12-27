import type { ObjectifLu, Proposition, SeanceEnRetard } from '../../api/types'
import { charge, chargeSansUnite, dateLongue, nombre } from '../../commun/format'

/*
 * Ce que l'accueil du Large écrit, tiré des données : du calcul de texte pur, testé. Rien n'est inventé,
 * ce qu'on ne sait pas est dit ou laissé de côté.
 */

/** « Traction lestée » → « Traction » : la charge, écrite à côté, dit déjà le lest. */
export function nomCourt(exercice: string): string {
  return exercice.replace(/\s+lestée?s?$/iu, '')
}

const HEURE = new Intl.DateTimeFormat('fr-FR', { hour: 'numeric', minute: '2-digit' })
const DATE = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
const JOUR = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' })

/** 13:05 → « 13 h 05 ». */
export const heureLongue = (d: Date | number): string => HEURE.format(d).replace(':', '\u00a0h\u00a0')
export const jourLong = (d: Date | number): string => premier(DATE.format(d))
/** « 1 mars » → « 1er mars ». */
const premier = (texte: string): string => texte.replace(/(^|\s)1(?=\s\p{L})/u, '$11er')
const jourDuMois = (iso: string): string => premier(JOUR.format(new Date(`${iso}T12:00:00`)))

/** Dans combien de temps est l'heure qu'on regarde : « dans 45 min », « dans 1 h 30 », « dans 6 h ». */
export function dansCombien(heures: number): string {
  const minutes = Math.round((heures * 60) / 15) * 15
  if (minutes < 60) return `dans ${Math.max(5, Math.round(heures * 12) * 5)}\u00a0min`
  const h = heures >= 3 ? Math.round(heures) : Math.floor(minutes / 60)
  const m = heures >= 3 ? 0 : minutes % 60
  return `dans ${h}\u00a0h${m ? `\u00a0${m}` : ''}`
}

/** « Samedi 26 décembre, dans 2 jours ». Sans date : la prochaine séance, sans plus. */
export function jourDeSeance(iso: string | null | undefined, maintenant: Date): string {
  if (!iso) return 'Prochaine séance'
  const midi = new Date(maintenant).setHours(12, 0, 0, 0)
  const ecart = Math.round((new Date(`${iso}T12:00:00`).getTime() - midi) / 864e5)
  const nom = premier(dateLongue(iso))
  const quand =
    ecart === 0
      ? 'aujourd’hui'
      : ecart === 1
        ? 'demain'
        : ecart > 1
          ? `dans ${ecart}\u00a0jours`
          : ecart === -1
            ? 'prévue hier'
            : `prévue il y a ${-ecart}\u00a0jours`
  return `${nom.charAt(0).toUpperCase()}${nom.slice(1)}, ${quand}`
}

export interface LigneDeTitre {
  cle: string
  mots: string
  charge?: string
  effort?: string
}

/** Au-delà, les lettres deviendraient petites : les derniers exercices se comptent. */
const LIGNES_MAX = 4

/** La séance en grandes lettres : une ligne par exercice, sa charge et son effort à côté. */
export function lignesDeSeance(propositions: readonly Proposition[], nom?: string | null): LigneDeTitre[] {
  if (propositions.length === 0) return [{ cle: 'nom', mots: nom?.trim() || 'Séance prévue' }]
  const montrees = propositions.length > LIGNES_MAX ? LIGNES_MAX - 1 : propositions.length
  const lignes: LigneDeTitre[] = propositions.slice(0, montrees).map((p, i) => ({
    cle: `${p.exercice_id}-${i}`,
    mots: `${nomCourt(p.exercice)} ${p.series}×${p.reps}`,
    charge:
      p.lest_kg === null
        ? 'à choisir'
        : p.lest_kg === 0 && !p.charge_externe
          ? 'poids du corps'
          : `${chargeSansUnite(p.lest_kg, p.charge_externe)}\u00a0kg`,
    effort: p.rpe_cible ? `effort ${nombre(p.rpe_cible)} sur 10` : undefined,
  }))
  const reste = propositions.length - montrees
  if (reste > 0) lignes.push({ cle: 'reste', mots: `+ ${reste} autres` })
  return lignes
}

/** Le détail des séances en retard : leurs noms, et le jour où elles étaient prévues. */
export function retards(liste: readonly SeanceEnRetard[]): string {
  const [premiere] = liste
  if (!premiere) return ''
  const pdc = / PDC$/u
  const tousAuCorps = liste.length <= 2 && liste.every((s) => pdc.test(s.titre))
  const noms = liste
    .slice(0, 2)
    .map((s) => (tousAuCorps ? s.titre.replace(pdc, '') : s.titre.replace(pdc, ' au poids du corps')))
  const enTout =
    liste.length > 2
      ? `${noms.join(', ')} et ${liste.length - 2} autre${liste.length > 3 ? 's' : ''}`
      : noms.join(' et ') + (tousAuCorps ? ' au poids du corps' : '')
  const dates = [...new Set(liste.map((s) => s.date))].sort()
  const accord = liste.length > 1 ? 'prévues' : 'prévue'
  const quand =
    dates.length === 1
      ? `${accord} le ${jourDuMois(dates[0]!)}`
      : `${accord} entre le ${jourDuMois(dates[0]!)} et le ${jourDuMois(dates.at(-1)!)}`
  return `${enTout}, ${quand}`
}

export interface Cadre {
  /** Hauteur et largeur où poser les lettres, et corps à ne pas dépasser. */
  hauteur: number
  largeur: number
  corps: number
  /** Place prise par chaque rangée en plus de ses lettres (la charge, au-dessus, sur un écran étroit). */
  entre: number
}

/** La hauteur de n rangées de grandes lettres, en corps (celle d'Accueil.module.css). */
export const HAUTEUR_RANGEES = (n: number): number => 0.82 * (n - 1) + 0.722
/** Largeur moyenne d'un signe en Bricolage étroit gras, en corps ; la mesure exacte se fait à l'écran. */
const SIGNE = 0.36

const corpsPossible = (rangees: readonly LigneDeTitre[], c: Cadre): number =>
  Math.min(
    c.corps,
    (c.hauteur - c.entre * rangees.length) / HAUTEUR_RANGEES(rangees.length),
    c.largeur / (SIGNE * Math.max(1, ...rangees.map((r) => r.mots.length))),
  )

/** Un nom long se coupe en deux rangées, à l'espace la plus proche du milieu. */
function couper(ligne: LigneDeTitre): LigneDeTitre[] {
  const milieu = ligne.mots.length / 2
  const espaces = [...ligne.mots].flatMap((c, i) => (c === ' ' ? [i] : []))
  const ou = espaces.sort((a, b) => Math.abs(a - milieu) - Math.abs(b - milieu))[0]
  if (ou === undefined) return [ligne]
  return [
    { cle: `${ligne.cle}-haut`, mots: ligne.mots.slice(0, ou) },
    { ...ligne, mots: ligne.mots.slice(ou + 1) },
  ]
}

/** Coupe les noms longs seulement si toute la séance y gagne des lettres nettement plus grandes. */
export function repartir(lignes: readonly LigneDeTitre[], cadre: Cadre): readonly LigneDeTitre[] {
  const longueur = Math.max(...lignes.map((l) => l.mots.length))
  if (longueur < 15) return lignes
  const coupees = lignes.flatMap((l) => (l.mots.length > longueur * 0.62 ? couper(l) : [l]))
  return corpsPossible(coupees, cadre) > corpsPossible(lignes, cadre) * 1.12 ? coupees : lignes
}

export interface Cap {
  jours: string
  titre: string
  detail: string
  /** Part de la corde parcourue vers la lampe, de 0 à 1 ; null si rien ne la mesure. */
  part: number | null
  niveau: string | null
  cible: string
}

/** L'objectif à montrer : le principal, sinon le premier en cours. */
export function objectifEnCours(objectifs: readonly ObjectifLu[] | undefined): ObjectifLu | undefined {
  return (
    objectifs?.find((o) => o.principal && o.statut === 'en_cours') ??
    objectifs?.find((o) => o.statut === 'en_cours')
  )
}

/**
 * Où l'on en est de la cible : les kilos qui manquent, ou ce qu'il faut en dire ; null si rien ne l'estime.
 * « Atteinte » vient du serveur, jamais du seul niveau : il la garde quand le niveau redescend, et il la
 * refuse quand la première estimation dépassait déjà la cible (il demande alors le max de départ).
 */
export function resteAFaire(o: ObjectifLu): number | string | null {
  if (o.progression?.cible_atteinte) return 'Cible atteinte'
  if (o.progression?.depart_a_preciser) return 'Départ à préciser'
  const niveau = o.calcul?.niveau_kg ?? o.progression?.e1rm_lest_kg ?? null
  if (niveau === null) return null
  const manque = Math.round((o.valeur_cible_kg - niveau) * 10) / 10
  return manque > 0 ? manque : 'Ton niveau y est'
}

/** Où en est l'objectif : le niveau d'aujourd'hui (celui qui sert à revoir la cible, sinon la mesure). */
export function lireObjectif(o: ObjectifLu): Cap {
  const niveau = o.calcul?.niveau_kg ?? o.progression?.e1rm_lest_kg ?? null
  const reste = resteAFaire(o)
  const j = o.jours_restants
  const date = premier(dateLongue(o.date_cible))
  const jour = j < 0 ? 'Échéance passée' : `${date.charAt(0).toUpperCase()}${date.slice(1)}`
  const suite =
    reste === null
      ? ''
      : typeof reste === 'number'
        ? `. Il te manque ${nombre(reste)}\u00a0kg.`
        : `. ${reste}.`
  return {
    jours: j === 0 ? 'Jour J' : j > 0 ? `J−${j}` : `J+${-j}`,
    titre: o.titre,
    detail: `${jour}${suite}`,
    part:
      niveau === null || o.valeur_cible_kg <= 0 ? null : Math.min(1, Math.max(0, niveau / o.valeur_cible_kg)),
    niveau: niveau === null ? null : charge(niveau, o.charge_externe).replace('PDC', '0\u00a0kg'),
    cible: charge(o.valeur_cible_kg, o.charge_externe),
  }
}
