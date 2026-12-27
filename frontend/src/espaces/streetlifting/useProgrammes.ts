import { api } from '../../api/client'
import { type BlocLu, messageErreur, type SeanceLue } from '../../api/types'
import { dateCourte } from '../../commun/format'
import { exiger, useDonnees } from '../../commun/useDonnees'
import type { Formulaire } from './formulaire'

/** Le lien d'une séance avec le programme : reconnu tout seul, choisi, ou refusé. */
export type Lien = Pick<Formulaire, 'bloc_id' | 'rang_modele' | 'hors_programme'>

export const AUTO = 'auto'
export const HORS = 'hors'

export const valeurDuLien = ({ bloc_id, rang_modele, hors_programme }: Lien) =>
  hors_programme ? HORS : bloc_id === null ? AUTO : `${bloc_id}:${rang_modele ?? ''}`

export function lienDe(valeur: string): Lien {
  if (valeur === AUTO || valeur === HORS)
    return { bloc_id: null, rang_modele: null, hors_programme: valeur === HORS }
  const [bloc, rang] = valeur.split(':')
  return { bloc_id: Number(bloc), rang_modele: rang ? Number(rang) : null, hors_programme: false }
}

/** « Traction 4×6, prévue le 11 déc. » */
export const nomPrevu = (titre: string, date: string | null | undefined) =>
  date ? `${titre}, prévue le ${dateCourte(date)}` : titre

export interface OptionProgramme {
  valeur: string
  libelle: string
}

/** Les séances d'un programme qu'on peut choisir. */
export interface GroupeProgramme {
  id: number
  nom: string
  options: OptionProgramme[]
}

export const useBlocs = () =>
  useDonnees(async () => exiger(await api.GET('/api/streetlifting/blocs'), (e) => messageErreur(e)), [])[0]

/** Ce qu'on peut choisir à cette date : les programmes en cours, et celui déjà choisi. Vide : rien à demander. */
export function programmesProposes(
  blocs: readonly BlocLu[],
  lien: Lien,
  date: string,
  reconnue: SeanceLue['programme'],
): { tete: OptionProgramme[]; groupes: GroupeProgramme[] } | null {
  const proposes = blocs.filter(
    (b) => b.id === lien.bloc_id || (b.debut <= date && (b.fin === null || b.fin >= date)),
  )
  if (proposes.length === 0 && !lien.hors_programme) return null
  return {
    tete: [
      {
        valeur: AUTO,
        libelle: reconnue?.automatique
          ? `Reconnue : ${nomPrevu(reconnue.titre, reconnue.date)}`
          : 'Automatique, d’après l’exercice et la date',
      },
      { valeur: HORS, libelle: 'Hors programme' },
    ],
    groupes: proposes.map((b) => ({
      id: b.id,
      nom: b.nom,
      options: [
        ...(b.id === lien.bloc_id && lien.rang_modele === null
          ? [{ valeur: `${b.id}:`, libelle: 'Séance non précisée' }]
          : []),
        ...b.seances.map((s, rang) => ({
          valeur: `${b.id}:${rang}`,
          libelle: nomPrevu(s.titre ?? s.nom, s.date),
        })),
      ],
    })),
  }
}
