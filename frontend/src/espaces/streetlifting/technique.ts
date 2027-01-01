/** Ce que disent les maintiens et le passage du menton, sans React. */
import type { SuiviTechnique } from '../../api/types'
import { charge, dateCourte } from '../../commun/format'
import { nomDeLaPrise } from './execution'

export type Maintien = SuiviTechnique['maintiens'][number]
export type Menton = SuiviTechnique['mentons'][number]

export interface Prise {
  nom: string
  /** Du plus récent au plus ancien. */
  maintiens: Maintien[]
}

/** Les maintiens, rangés par prise ; la prise la plus travaillée d'abord. */
export function parPrise(maintiens: readonly Maintien[]): Prise[] {
  const prises = new Map<string, Maintien[]>()
  for (const m of maintiens) {
    const nom = nomDeLaPrise(m.prise) ?? 'prise non précisée'
    prises.set(nom, [m, ...(prises.get(nom) ?? [])])
  }
  return [...prises]
    .map(([nom, liste]) => ({ nom, maintiens: liste }))
    .sort((a, b) => b.maintiens.length - a.maintiens.length)
}

const leLong = (liste: readonly Maintien[]) => Math.max(...liste.map((m) => m.duree_s))
const enKg = (kilos: number) => (kilos === 0 ? 'au poids du corps' : `à ${charge(kilos)}`)

/**
 * Quelle prise tient le plus longtemps ? On ne compare qu'à charge égale : 20 s à +10 kg et 15 s à +20 kg ne se
 * départagent pas. La charge retenue est la dernière travaillée dans deux prises.
 */
export function comparerLesPrises(maintiens: readonly Maintien[]): string | null {
  const connus = maintiens.filter((m) => m.prise)
  if (connus.length === 0) return null
  const prises = parPrise(connus)
  const seule = prises[0]!
  if (prises.length === 1) return `Seulement en ${seule.nom} pour l’instant : rien à comparer.`
  const commune = connus.findLast((m) =>
    connus.some((autre) => autre.lest_kg === m.lest_kg && autre.prise !== m.prise),
  )
  if (!commune) return 'Pas encore deux prises tenues à la même charge : rien à comparer.'
  const [premiere, seconde] = parPrise(connus.filter((m) => m.lest_kg === commune.lest_kg))
    .map((p) => ({ nom: p.nom, duree: leLong(p.maintiens) }))
    .sort((a, b) => b.duree - a.duree)
  const ou = enKg(commune.lest_kg)
  if (premiere!.duree === seconde!.duree)
    return `Aussi longtemps en ${premiere!.nom} qu’en ${seconde!.nom} : ${premiere!.duree} s ${ou}.`
  return `Tu tiens plus longtemps en ${premiere!.nom} : ${premiere!.duree} s contre ${seconde!.duree} s en ${seconde!.nom}, ${ou}.`
}

/** « Maintiens et menton » : seulement ce qui a été noté. */
export const titreTechnique = ({ maintiens, mentons }: SuiviTechnique): string =>
  maintiens.length === 0 ? 'Passage du menton' : mentons.length === 0 ? 'Maintiens' : 'Maintiens et menton'

const notees = (m: Menton) => m.oui + m.limite + m.non

/** Le menton passe-t-il de mieux en mieux ? La dernière séance notée, comparée à celle d'avant. */
export function lireLeMenton(mentons: readonly Menton[]): string | null {
  const derniere = mentons.at(-1)
  if (!derniere) return null
  const fait = (m: Menton) => `${m.oui} série${m.oui > 1 ? 's' : ''} sur ${notees(m)}`
  const avant = mentons.at(-2)
  return (
    `Il passe franchement sur ${fait(derniere)} le ${dateCourte(derniere.date)}` +
    (avant ? `, contre ${fait(avant)} la fois d’avant.` : '.')
  ).replace(/\.\.$/, '.')
}

/** « 4 oui, 1 limite · jusqu’à +20 kg » */
export function direMenton(m: Menton): string {
  const mots = [m.oui && `${m.oui} oui`, m.limite && `${m.limite} limite`, m.non && `${m.non} non`]
  const plafond =
    m.charge_passee_kg == null
      ? ''
      : m.charge_passee_kg === 0
        ? ' · passé au poids du corps'
        : ` · passé jusqu’à ${charge(m.charge_passee_kg)}`
  return mots.filter(Boolean).join(', ') + plafond
}

export const direMaintien = (m: Maintien): string =>
  `${m.duree_s} s ${enKg(m.lest_kg)}` +
  (m.duree_prevue_s && m.duree_prevue_s !== m.duree_s ? ` (prévu ${m.duree_prevue_s} s)` : '')
