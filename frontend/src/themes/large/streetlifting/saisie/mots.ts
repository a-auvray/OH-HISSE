/** Les mots de la saisie : comment une séance se dit en français. */
import type { Exercice } from '../../../../api/types'
import {
  estTenue,
  type Groupe,
  type Methode,
  type Module,
} from '../../../../espaces/streetlifting/formulaire'
import { LIBELLES_MODULES } from '../../../../espaces/streetlifting/modules'
import { ciblesDe, compteDe, ecrire, type Exo, type Manque, type Nombre, type Reste } from './ecriture'

export const TEINTES: Record<Module, string> = {
  force: 'var(--pavillon-force)',
  volume: 'var(--pavillon-volume)',
  poids_de_corps: 'var(--pavillon-poids-de-corps)',
  test: 'var(--pavillon-test)',
}
export const nomDuModule = (module: Module) => LIBELLES_MODULES[module].nom

/** « Traction lestée » se dit « traction » : la phrase donne déjà le lest. */
export function nomCourt(exercice: Pick<Exercice, 'nom'>): string {
  const court = exercice.nom.replace(/\s+(lestée?s?|poids de corps)$/i, '')
  return court.charAt(0).toLowerCase() + court.slice(1)
}

export const DITES: Record<Methode, { dite: string; compte: string }> = {
  cluster: { dite: 'en cluster', compte: 'Compte toutes les répétitions du cluster : 3 × 1 font 3.' },
  echelle: { dite: 'en échelle', compte: 'Compte toute l’échelle : 1, 2 et 3 font 6.' },
  degressive: { dite: 'en dégressif', compte: 'Compte toutes les répétitions, à la charge la plus lourde.' },
  rest_pause: { dite: 'en rest-pause', compte: 'Compte toutes les répétitions, mini-séries comprises.' },
  myo_reps: { dite: 'en myo-reps', compte: 'Compte toutes les répétitions, activation comprise.' },
  pause: { dite: 'avec pause', compte: 'Un arrêt marqué à chaque répétition.' },
  maintien: { dite: 'en maintien', compte: 'Note les secondes tenues, au chrono ou à la main.' },
  partielle_haute: { dite: 'en demi haute', compte: 'Moitié haute du mouvement seulement.' },
  tempo: { dite: 'en tempo', compte: 'Montée ou descente ralentie.' },
  negative: { dite: 'en négatives', compte: 'Descentes seules, freinées.' },
}

export const majuscule = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
export const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`

/** « +30 » au lest, « 85 » à la barre. */
export const signer = (texte: string, exercice: Pick<Exercice, 'charge_externe'>) =>
  exercice.charge_externe ? texte : `+${texte}`

const etendue = (valeurs: string[]): string | null => {
  const n = valeurs.filter((v) => v !== '').map((v) => Number(v.replace(',', '.')))
  if (n.length === 0) return null
  const [a, b] = [Math.min(...n), Math.max(...n)]
  return a === b ? ecrire(a) : `${ecrire(a)} à ${ecrire(b)}`
}

/** « 3 montées puis », « puis 3 plus légères » : les séries qui entourent le travail. */
export const autour = (groupe: Groupe) => ({
  montees: groupe.series.filter((s) => s.typeSerie === 'montee').length,
  legeres: groupe.series.filter((s) => s.typeSerie === 'backoff').length,
})

/** « +30 kg, 3 fois 3 en cluster, effort 10 » */
export function direGroupe(groupe: Groupe, exercice: Exercice, module: Module, effort = true): string {
  const travail = ciblesDe(groupe, null)
  const lest = etendue(travail.map((s) => s.lest))
  const tenue = travail.some((s) => estTenue(groupe, s))
  const reps = etendue(travail.map((s) => compteDe(groupe, s)))
  const rpe = etendue(travail.map((s) => s.rpe))
  const { legeres } = autour(groupe)
  const morceaux = [
    module !== 'poids_de_corps' && lest !== null && `${signer(lest, exercice)} kg`,
    module === 'test' && reps === '1'
      ? null
      : `${travail.length} fois ${reps ?? '?'}${tenue ? ' s' : ''}${groupe.methode ? ` ${DITES[groupe.methode].dite}` : ''}`,
    effort && rpe !== null && `effort ${rpe}`,
    legeres > 0 && `puis ${legeres} plus légère${legeres > 1 ? 's' : ''}`,
  ]
  return morceaux.filter(Boolean).join(', ')
}

const NOMS: Record<Nombre, string> = {
  lest: 'Lest',
  series: 'Séries',
  reps: 'Répétitions',
  duree: 'Secondes tenues',
  effort: 'Effort sur 10',
}
export const nomDuNombre = (nombre: Nombre, exercice: Pick<Exercice, 'charge_externe'>) =>
  nombre === 'lest' && exercice.charge_externe ? 'Charge' : NOMS[nombre]

/** Un échauffement ; dans un test, un palier de la montée en charge. */
const nomDeLaMontee = (groupe: Groupe) => (groupe.module === 'test' ? 'montée' : 'échauffement')

/** « Montée 2 », « échauffement 1 », « série 1 » : le rang parmi les siennes. */
export function rangDe(groupe: Groupe, serie: string): string {
  const s = groupe.series.find((x) => x.cle === serie)
  const memes = groupe.series.filter((x) => (x.typeSerie === 'montee') === (s?.typeSerie === 'montee'))
  return `${s?.typeSerie === 'montee' ? nomDeLaMontee(groupe) : 'série'} ${memes.findIndex((x) => x.cle === serie) + 1}`
}

const CE_QUI_MANQUE: Record<Nombre, string> = {
  lest: 'la charge',
  series: 'le nombre de séries',
  reps: 'les répétitions',
  duree: 'les secondes tenues',
  effort: 'l’effort',
}
const deLe = (nom: string) => (/^[aeiouyéèêâîôûh]/i.test(nom) ? `d’${nom}` : `de ${nom}`)

/** « Il manque la charge de traction, montée 1. » */
export function direManque({ exo, nombre, serie }: Manque): string {
  const ou = serie && exo.groupe ? `, ${rangDe(exo.groupe, serie)}` : ''
  return `Il manque ${CE_QUI_MANQUE[nombre]} ${deLe(nomCourt(exo.exercice))}${ou}.`
}

/** « Dips et 2 séries de traction : c’est fait ? » Un effort se ressent : proposé, il ne s'écrit pas tout seul. */
export function direReste(reste: readonly Reste[]): string {
  const noms = reste.map((r) =>
    r.tout
      ? nomCourt(r.exo.exercice)
      : `${pluriel(r.series.length, 'série')} ${deLe(nomCourt(r.exo.exercice))}`,
  )
  const liste =
    noms.length > 3
      ? `${noms.slice(0, 2).join(', ')} et ${noms.length - 2} autres`
      : noms.length > 1
        ? `${noms.slice(0, -1).join(', ')} et ${noms.at(-1)}`
        : (noms[0] ?? '')
  const sansEffort = reste.some((r) =>
    r.exo.groupe?.series.some((s) => s.rpe === '' && r.series.includes(s.cle)),
  )
  return `${majuscule(liste)} : c’est fait ?${sansEffort ? ' L’effort restera vide.' : ''}`
}

/** Une phrase entière, pour un lecteur d'écran. */
export function direExo(exo: Exo): string {
  const tete = `${nomDuModule(exo.module)}, ${nomCourt(exo.exercice)}`
  return exo.renfo
    ? `${tete}, ${pluriel(exo.renfo.series, 'série')}`
    : `${tete}, ${direGroupe(exo.groupe!, exo.exercice, exo.module)}`
}
