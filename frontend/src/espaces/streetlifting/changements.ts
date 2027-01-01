import { api } from '../../api/client'
import {
  type ChangementDemande,
  messageErreur,
  type SeanceLue,
  type SeancePrevue,
  type SeanceRetouchee,
} from '../../api/types'
import { dateCourte } from '../../commun/format'
import { titreDe } from './detailDeSeance'

/** Une séance du calendrier : faite, ou prévue par un programme. */
export type DuCalendrier = SeanceLue | SeancePrevue

export const estFaite = (s: DuCalendrier): s is SeanceLue => 'id' in s
export const nomDe = (s: DuCalendrier): string => (estFaite(s) ? titreDe(s) : s.titre)
export const memeSeance = (a: DuCalendrier, b: DuCalendrier): boolean =>
  estFaite(a)
    ? estFaite(b) && a.id === b.id
    : !estFaite(b) && a.bloc_id === b.bloc_id && a.rang_modele === b.rang_modele

/** Une séance faite reste dans le passé, une séance à faire va de l'avant. */
export const peutAller = (s: DuCalendrier, iso: string, jour: string): boolean =>
  iso !== s.date && (estFaite(s) ? iso <= jour : iso >= jour)

/** De quoi désigner une séance prévue. */
export type Reperee = Pick<SeancePrevue, 'bloc_id' | 'rang_modele' | 'titre' | 'date'>

export type Issue = { fait: true } | { fait: false; avertissements: string[]; erreur?: string }

const HORS_LIGNE = 'Impossible de joindre l’application : rien n’a changé.'
const A_RELANCER = 'L’application doit être relancée pour le faire : rien n’a changé.'

/** Change la date d'une séance faite, la supprime ou la rétablit. Ce qui y est noté ne change jamais. */
export async function retoucherSeance(id: number, corps: SeanceRetouchee): Promise<Issue> {
  try {
    const { data, error, response } = await api.PATCH('/api/streetlifting/seances/{seance_id}', {
      params: { path: { seance_id: id } },
      body: corps,
    })
    if (data) return { fait: true }
    const erreur = response.status === 405 ? A_RELANCER : messageErreur(error)
    return { fait: false, avertissements: [], erreur }
  } catch {
    return { fait: false, avertissements: [], erreur: HORS_LIGNE }
  }
}

/** Demande un changement ; sans confirmation, l'appli peut répondre par des avertissements et ne rien faire. */
export async function changerSeance(
  seance: Pick<Reperee, 'bloc_id' | 'rang_modele'>,
  demande: Pick<ChangementDemande, 'action'> & Partial<ChangementDemande>,
): Promise<Issue> {
  try {
    const { data, error } = await api.POST('/api/streetlifting/blocs/{bloc_id}/seances/{rang}/changement', {
      params: { path: { bloc_id: seance.bloc_id, rang: seance.rang_modele } },
      body: { confirme: false, ...demande },
    })
    if (!data) return { fait: false, avertissements: [], erreur: messageErreur(error) }
    return data.applique ? { fait: true } : { fait: false, avertissements: data.avertissements ?? [] }
  } catch {
    return {
      fait: false,
      avertissements: [],
      erreur: HORS_LIGNE,
    }
  }
}

/** « Décalée du 23 déc. au 24 déc. » ; « Abandonnée (annulé) ». */
export function phraseDuJournal(c: NonNullable<SeancePrevue['journal']>[number]): string {
  const phrase = {
    abandonner: 'Abandonnée',
    retirer: 'Supprimée',
    modifier: 'Exercices changés',
    deplacer: `Décalée du ${c.du ? dateCourte(c.du) : '?'} au ${c.au ? dateCourte(c.au) : '?'}`,
  }[c.action]
  return `${phrase}${c.annule ? ' (annulé)' : ''}`
}

/** Le nom de la séance à venir, et son jour si ce n'est pas aujourd'hui. */
export function nomEtJour(
  seance: { nom?: string | null; prevue_le?: string | null } | null | undefined,
): string | null {
  if (!seance?.nom) return null
  return seance.prevue_le ? `${seance.nom} · ${dateCourte(seance.prevue_le)}` : seance.nom
}
