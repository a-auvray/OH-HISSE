/** Raccourcis vers les types générés depuis l'OpenAPI du backend. */
import type { components } from './schema'

type Schemas = components['schemas']

export type Exercice = Schemas['ExerciceLu']
export type SeanceLue = Schemas['SeanceLue']
export type SeanceEcrite = Schemas['SeanceEcrite']
export type SerieEcrite = Schemas['SerieEcrite']
export type SeanceDuJour = Schemas['SeanceDuJour']
export type SeancePrevue = Schemas['SeancePrevue']
export type PeriodeColoree = Schemas['PeriodeLue']
export type SeanceEnRetard = Schemas['SeanceEnRetard']
export type ChangementDemande = Schemas['ChangementDemande']
export type ContenuVoulu = Schemas['ContenuVoulu']
export type SeanceRetouchee = Schemas['SeanceRetouchee']
export type SeanceSupprimee = Schemas['SeanceSupprimee']
export type TypeSeance = NonNullable<SeanceLue['type_seance']>
export type Proposition = Schemas['Proposition']
export type PointEvolution = Schemas['PointEvolution']
export type SuiviTechnique = Schemas['SuiviTechnique']
export type BlocLu = Schemas['BlocLu']
export type ApercuImport = Schemas['ApercuImport']
export type ApercuDUnBloc = Schemas['ApercuDUnBloc']
export type ImportFait = Schemas['ImportFait']
export type ObjectifLu = Schemas['ObjectifLu']
export type ObjectifEcrit = Schemas['ObjectifEcrit']
export type PoidsActuel = Schemas['PoidsActuel']
export type PeseeLue = Schemas['PeseeLue']
export type Conditions = Schemas['Conditions']
export type TraitDeCote = Schemas['TraitDeCote']
export type Spot = Schemas['SpotLu']
export type Sortie = Schemas['SortieLue']
export type SortieEcrite = Schemas['SortieEcrite']
export type Assistant = Schemas['Assistant']
export type Danger = Schemas['Danger']
export type Niveau = Schemas['Danger']['niveau']
export type EtatDuJour = Schemas['EtatDuJour']
export type Nuit = Schemas['NuitLue']
export type Briefing = Schemas['BriefingLu']
export type RappelEnCours = Schemas['RappelEnCours']
export type SectionRappel = Schemas['SectionRappel']
export type ReglagesRappels = Schemas['Reglages']
export type ProgrammeWindows = Schemas['ProgrammeWindows']

/** Message lisible d'une erreur FastAPI : `detail` texte, ou liste d'erreurs de validation. */
export function messageErreur(erreur: unknown, parDefaut = 'Une erreur est survenue.'): string {
  if (!erreur || typeof erreur !== 'object' || !('detail' in erreur)) return parDefaut
  const { detail } = erreur
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    return detail
      .map((e: { loc?: unknown[]; msg?: string }) => {
        const champ = (e.loc ?? []).filter((x) => x !== 'body').join(' › ')
        // Pydantic préfixe les erreurs de nos validateurs par « Value error, » : inutile à l'écran.
        const message = (e.msg ?? '').replace(/^Value error, /, '')
        return champ ? `${champ} : ${message}` : message
      })
      .join('\n')
  }
  return parDefaut
}
