import type { ObjectifLu, PointEvolution } from '../../../api/types'
import { charge, chargeSansUnite, dateLongue, depuisIso, nombre } from '../../../commun/format'
import { suivante } from '../../../espaces/streetlifting/chronologie'
import type { DefinitionMetrique } from '../../../espaces/streetlifting/metriques'
import type { Repere } from './reperes'

/** Ce qu'on lit au fil à plomb : une date, un grand chiffre, ce qu'il mesure, et ce qui a été fait. */
export interface Lecture {
  quand: string
  /** `null` : rien à afficher en grand. */
  valeur: number | null
  ecrire: (v: number) => string
  unite: string
  quoi: string
  details: string[]
}

export interface Contexte {
  definition: DefinitionMetrique
  externe: boolean
  objectif: ObjectifLu | null
  /** Toutes les séances de l'exercice : de quoi savoir ce que compte un total de la semaine ou du mois. */
  seances: readonly PointEvolution[]
}

const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const pluriel = (n: number, mot: string) => `${nombre(n)} ${mot}${n > 1 ? 's' : ''}`

/** « 3×5 à +22 kg, effort 8,3 sur 10 » */
function faites(s: PointEvolution): string[] {
  return (s.natures ?? []).map((n) => {
    const poids =
      n.charge_max_kg === null
        ? ', rien de réussi'
        : n.charge_max_kg === 0 && !s.charge_externe
          ? ' au poids du corps'
          : ` à ${charge(n.charge_max_kg, s.charge_externe)}`
    return `${n.format}${poids}${n.rpe_moyen === null ? '' : `, effort ${nombre(n.rpe_moyen)} sur 10`}`
  })
}

/** Sans pesée, le serveur ne compte que le lest : on ne dit « compris » que si ça l'est. */
function poidsCompris(seances: readonly PointEvolution[]): string {
  const sans = seances.filter((s) => s.poids_du_corps_kg == null).length
  if (sans === 0) return 'poids du corps compris'
  return sans === seances.length
    ? 'lest seul, poids du corps inconnu'
    : `poids du corps compris, sauf ${pluriel(sans, 'séance')} sans pesée`
}

/** Le détail d'une séance : ce qui a été fait, le travail total, et d'où sort le max. */
function detailSeance(s: PointEvolution): string[] {
  const poids = s.poids_du_corps_kg
  return [
    ...faites(s),
    `${pluriel(s.series, 'série')}, ${pluriel(s.reps, 'répétition')}`,
    `${nombre(s.tonnage_kg)} kg hissés${s.charge_externe ? '' : `, ${poidsCompris([s])}`}`,
    ...(s.e1rm_total_kg != null && !s.charge_externe && poids != null
      ? [`Max : ${nombre(s.e1rm_total_kg)} kg en tout, moins tes ${nombre(poids)} kg`]
      : []),
  ]
}

function echeance(jours: number): string {
  if (jours === 0) return 'aujourd’hui'
  if (jours === 1) return 'demain'
  return jours > 0 ? `dans ${jours} jours` : `échéance passée depuis ${pluriel(-jours, 'jour')}`
}

/** Les décimales de l'arrivée : un chiffre qui défile ne change pas de largeur à chaque image. */
const decimales = (cible: number) => (v: number) =>
  Number.isInteger(cible) ? Math.round(v) : Math.round(v * 10) / 10

export function lireRepere(r: Repere, { definition, externe, objectif, seances: toutes }: Contexte): Lecture {
  const enCharge = (cible: number) => {
    const arrondir = decimales(cible)
    return (v: number) => chargeSansUnite(arrondir(v), externe)
  }

  if (r.genre === 'objectif' && objectif) {
    const conseil = objectif.revision
    return {
      quand: majuscule(dateLongue(r.date)),
      valeur: r.valeur,
      ecrire: enCharge(r.valeur ?? 0),
      unite: 'kg',
      quoi: `Ton objectif, ${echeance(objectif.jours_restants)}`,
      details: [
        objectif.titre,
        ...(conseil
          ? [`Objectif conseillé : ${charge(conseil.cible_kg, externe)}`, `${conseil.raison}.`]
          : []),
      ],
    }
  }

  const details = r.seances.flatMap(detailSeance)
  if (r.genre === 'sans-mesure') {
    const charges = r.seances.flatMap((s) => (s.charge_max_kg == null ? [] : [s.charge_max_kg]))
    const plus = charges.length ? Math.max(...charges) : null
    return {
      quand: majuscule(dateLongue(r.date)),
      valeur: plus,
      ecrire: plus === 0 ? (v) => nombre(Math.round(v)) : enCharge(plus ?? 0),
      unite: 'kg',
      quoi:
        plus === null
          ? 'Rien de réussi, sans max estimé'
          : plus === 0 && !externe
            ? 'Au poids du corps, sans max estimé'
            : 'Charge la plus lourde, sans max estimé',
      details,
    }
  }

  const { point } = r
  const valeur = r.valeur ?? 0
  const semaine = point?.periode === 'semaine'
  const mois = point?.periode === 'mois'
  const jour = depuisIso(r.date)
  const quand = semaine
    ? `Semaine du ${jour.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`
    : mois
      ? majuscule(jour.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }))
      : majuscule(dateLongue(r.date))
  const de = semaine ? ' de la semaine' : mois ? ' du mois' : ''
  const arrondir = decimales(valeur)
  const seances = point?.seances ?? 0
  const commun = {
    quand,
    valeur,
    ecrire: (v: number) => nombre(arrondir(v)),
    unite: '',
    details: details.length
      ? details
      : [
          seances === 0 ? 'Aucune séance' : pluriel(seances, 'séance'),
          ...(point?.detail ? [point.detail.replaceAll(' · ', ', ')] : []),
          ...(point?.enCours
            ? [`${mois ? 'Le mois' : 'La semaine'} n’est pas terminé${mois ? '' : 'e'}`]
            : []),
        ],
  }
  switch (definition.id) {
    case 'e1rm_lest_kg':
      return {
        ...commun,
        ecrire: enCharge(valeur),
        unite: 'kg',
        quoi: de ? `Meilleur max estimé${de}` : 'Max estimé sur une répétition',
      }
    case 'charge_max_kg':
      return { ...commun, ecrire: enCharge(valeur), unite: 'kg', quoi: `Charge la plus lourde${de}` }
    case 'tonnage_kg': {
      const fin = suivante(r.date, mois ? 'mois' : 'semaine')
      const comptees = toutes.filter((s) => s.date >= r.date && s.date < fin)
      return {
        ...commun,
        unite: 'kg',
        quoi: externe ? 'Hissés en tout' : `Hissés en tout, ${poidsCompris(comptees)}`,
      }
    }
    case 'series':
      return { ...commun, quoi: valeur > 1 ? 'Séries de travail' : 'Série de travail' }
    case 'reps':
      return { ...commun, quoi: valeur > 1 ? 'Répétitions' : 'Répétition' }
    default:
      return { ...commun, unite: 'sur 10', quoi: `Effort moyen${de}` }
  }
}
