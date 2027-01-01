import { chargeSansUnite, dateCourte, nombre } from '../../commun/format'
import type { Point } from './chronologie'
import type { DefinitionMetrique } from './metriques'

export interface PourRepondre {
  definition: DefinitionMetrique
  points: readonly Point[]
  /** Le premier max estimé, l'actuel (le meilleur des quatre dernières semaines) et le record. */
  premier: Point | undefined
  dernier: Point | undefined
  meilleur: Point | undefined
  externe: boolean
}

const arrondi = (v: number) => Math.round(v * 10) / 10

/** « Oui, +6 kg depuis le 4 nov. » : l'actuel se compare au premier, et le record est dit s'il est ailleurs. */
function force({ premier, dernier, meilleur, externe }: PourRepondre): string | null {
  if (!premier || !dernier || !meilleur) return null
  const enKg = (p: Point) => `${chargeSansUnite(p.valeur, externe)} kg`
  const gagne = arrondi(dernier.valeur - premier.valeur)
  const record = meilleur.valeur === dernier.valeur
  const rappel = record
    ? ''
    : ` Ton record reste ${enKg(meilleur)}, le ${dateCourte(meilleur.date)}`.replace(/\.?$/, '.')
  if (gagne > 0)
    return `Oui, +${nombre(gagne)} kg depuis le ${phrase(premier.date)}${rappel || ' C’est ton record.'}`
  if (gagne < 0)
    return `Pas en ce moment : ${nombre(-gagne)} kg de moins que le ${phrase(premier.date)}${rappel}`
  return `Pas encore : ton record du ${dateCourte(meilleur.date)} tient toujours.`
}

/** Une date en fin de phrase : « 4 nov. » porte déjà son point. */
const phrase = (iso: string) => dateCourte(iso).replace(/\.?$/, '.')

/**
 * La réponse à la question du graphique, en une phrase tirée des points affichés. `null` : rien à répondre
 * encore (la remarque ou la page vide dit pourquoi).
 */
export function repondre(a: PourRepondre): string | null {
  const { definition, points } = a
  const [premier, dernier] = [points[0], points.at(-1)]
  if (!premier || !dernier) return null
  if (definition.genre === 'cumul') {
    const total = points.reduce((somme, p) => somme + p.valeur, 0)
    return `${nombre(Math.round(total))} ${definition.unite === 'reps' ? 'répétitions' : definition.unite} depuis le ${phrase(premier.date)}`
  }
  if (definition.genre === 'estimation') {
    if (points.length === 1 && a.premier === a.meilleur)
      return 'Un seul max estimé pour l’instant : rien à comparer encore.'
    return force(a)
  }
  if (points.length < 2) return null
  const ecart = arrondi(dernier.valeur - premier.valeur)
  if (definition.id === 'rpe_moyen')
    return ecart === 0
      ? `Pareil que le ${phrase(premier.date)}`
      : `Plus ${ecart > 0 ? 'dur' : 'facile'} : ${ecart > 0 ? '+' : '−'}${nombre(Math.abs(ecart))} point${Math.abs(ecart) >= 2 ? 's' : ''} d’effort depuis le ${phrase(premier.date)}`
  if (ecart === 0) return `Autant que le ${phrase(premier.date)}`
  return ecart > 0
    ? `Oui, +${nombre(ecart)} kg depuis le ${phrase(premier.date)}`
    : `Non, ${nombre(-ecart)} kg de moins que le ${phrase(premier.date)}`
}
