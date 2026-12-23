import { METHODES } from './modules'

/** « Cluster », « Échelle »… : dit d'un coup d'œil qu'une série n'est pas classique. Commun à tous les thèmes. */
export function EtiquetteMethode({ methode }: { methode?: string | null }) {
  const trouvee = METHODES.find((m) => m.valeur === methode)
  if (!trouvee) return null
  return <span className="etiquette-methode">{trouvee.nom}</span>
}
