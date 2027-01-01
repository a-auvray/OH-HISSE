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

interface ErreurDeChamp {
  loc?: unknown[]
  msg?: string
  type?: string
  ctx?: Record<string, unknown>
}

/** Les champs qu'on remplit à la main, comme l'écran les nomme. */
const CHAMPS: Record<string, string> = {
  poids_kg: 'Poids',
  heures: 'Sommeil',
  qualite: 'Qualité',
  valeur_cible_kg: 'Charge visée',
  depart_kg: 'Max de départ',
  date_cible: 'Échéance',
  titre: 'Titre',
  nom: 'Nom',
  note: 'Note',
  libelle: 'Nom',
  date: 'Date',
  debut: 'Début',
  fin: 'Fin',
  duree_min: 'Durée',
  taille_cm: 'Taille',
  reps: 'Répétitions',
  lest_kg: 'Charge',
  rpe: 'Effort',
  ressenti: 'Ressenti',
  email: 'Adresse e-mail',
  mot_de_passe: 'Mot de passe',
}

/** Les refus de Pydantic qu'une saisie peut provoquer ; le serveur les écrit en anglais. */
function enFrancais({ type = '', ctx = {} }: ErreurDeChamp): string | null {
  const n = (cle: string) => String(ctx[cle]).replace('.', ',')
  if (type === 'less_than_equal') return `${n('le')} au plus.`
  if (type === 'less_than') return `moins de ${n('lt')}.`
  if (type === 'greater_than_equal') return `${n('ge')} au moins.`
  if (type === 'greater_than') return `plus de ${n('gt')}.`
  if (type === 'string_too_long') return `${n('max_length')} caractères au plus.`
  if (type === 'string_too_short')
    return `${n('min_length')} caractère${ctx['min_length'] === 1 ? '' : 's'} au moins.`
  if (type === 'missing') return 'à remplir.'
  if (/^(float|int|decimal)_/.test(type)) return 'un nombre est attendu.'
  if (/^(date|time)/.test(type)) return 'date ou heure invalide.'
  return null
}

/** Message lisible d'une erreur FastAPI : `detail` texte, ou liste d'erreurs de validation. */
export function messageErreur(erreur: unknown, parDefaut = 'Une erreur est survenue.'): string {
  if (!erreur || typeof erreur !== 'object' || !('detail' in erreur)) return parDefaut
  const { detail } = erreur
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    return detail
      .map((e: ErreurDeChamp) => {
        const lieu = (e.loc ?? []).filter((x) => x !== 'body')
        const champ = CHAMPS[String(lieu.at(-1))] ?? lieu.join(' › ')
        // Pydantic préfixe les erreurs de nos validateurs par « Value error, » : inutile à l'écran.
        const message = enFrancais(e) ?? (e.msg ?? '').replace(/^Value error, /, '')
        return champ ? `${champ} : ${message}` : message
      })
      .join('\n')
  }
  return parDefaut
}
