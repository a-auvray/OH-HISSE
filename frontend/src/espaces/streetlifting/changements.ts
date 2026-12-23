import { api } from '../../api/client'
import { type ChangementDemande, messageErreur, type SeancePrevue } from '../../api/types'
import { dateCourte } from '../../commun/format'

/** De quoi désigner une séance prévue. */
export type Reperee = Pick<SeancePrevue, 'bloc_id' | 'rang_modele' | 'titre' | 'date'>

export type Issue = { fait: true } | { fait: false; avertissements: string[]; erreur?: string }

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
      erreur: 'Impossible de joindre l’application : rien n’a changé.',
    }
  }
}

/** « Décalée du 23 déc. au 24 déc. » ; « Abandonnée (annulé) ». */
export function phraseDuJournal(c: NonNullable<SeancePrevue['journal']>[number]): string {
  const phrase =
    c.action === 'abandonner'
      ? 'Abandonnée'
      : `Décalée du ${c.du ? dateCourte(c.du) : '?'} au ${c.au ? dateCourte(c.au) : '?'}`
  return `${phrase}${c.annule ? ' (annulé)' : ''}`
}

/** Le nom de la séance à venir, et son jour si ce n'est pas aujourd'hui. */
export function nomEtJour(
  seance: { nom?: string | null; prevue_le?: string | null } | null | undefined,
): string | null {
  if (!seance?.nom) return null
  return seance.prevue_le ? `${seance.nom} · ${dateCourte(seance.prevue_le)}` : seance.nom
}
