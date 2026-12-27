import type { Exercice } from '../../api/types'
import { MODELES, type Module, MODULES } from './formulaire'

/** Ce que chaque module propose, d'après la liste d'exercices du serveur. */
export interface Catalogue {
  liste: Exercice[]
  exercice: (id: number) => Exercice | undefined
  categorie: (id: number) => string | undefined
  /** Exercices à séries détaillées de chaque module. */
  choix: Record<Module, Exercice[]>
  /** L'isolation se compte en séries seulement : elle vit dans Volume. */
  renfo: Exercice[]
  /** Les modules qui ont au moins un exercice. */
  disponibles: Module[]
  /** Les modèles dont tous les exercices existent. */
  modeles: (typeof MODELES)[number][]
}

export function catalogueDe(liste: Exercice[]): Catalogue {
  const parId = new Map(liste.map((e) => [e.id, e]))
  const deCategorie = (voulue: string) => liste.filter((e) => e.categorie === voulue)
  const principaux = deCategorie('principal')
  const choix: Record<Module, Exercice[]> = {
    force: principaux,
    volume: principaux,
    poids_de_corps: deCategorie('poids_de_corps'),
    test: principaux,
  }
  return {
    liste,
    exercice: (id) => parId.get(id),
    categorie: (id) => parId.get(id)?.categorie,
    choix,
    renfo: deCategorie('renfo'),
    disponibles: MODULES.filter((m) => choix[m].length > 0),
    modeles: MODELES.filter((m) => m.lignes.every((l) => liste.some((e) => e.slug === l.slug))),
  }
}
