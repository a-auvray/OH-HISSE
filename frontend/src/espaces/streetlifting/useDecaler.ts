import { useState } from 'react'

import type { SeancePrevue } from '../../api/types'
import { aujourdhui, dateCourte } from '../../commun/format'
import { changerSeance, type Reperee } from './changements'

export interface PropsDecaler {
  seance: Reperee & Pick<SeancePrevue, 'statut' | 'journal'>
  /** Un jour déjà choisi (la séance vient d'y être glissée) et ce que l'appli en dit. */
  proposition?: { au: string; avertissements: string[]; erreur?: string } | null
  /** Appelé après chaque changement enregistré, avec ce qui vient de se passer. */
  fait: (phrase: string) => void
}

/** Décaler, abandonner ou annuler. Sans confirmation, l'appli peut prévenir et ne rien faire. */
export function useDecaler({ seance, proposition, fait }: PropsDecaler) {
  const jour = aujourdhui()
  const [au, setAu] = useState(proposition?.au ?? (seance.date > jour ? seance.date : jour))
  const [avertissements, setAvertissements] = useState(proposition?.avertissements ?? [])
  const [erreur, setErreur] = useState(proposition?.erreur ?? null)
  const [enCours, setEnCours] = useState(false)
  const journal = seance.journal ?? []

  async function demander(demande: Parameters<typeof changerSeance>[1], phrase: string) {
    setEnCours(true)
    setErreur(null)
    const issue = await changerSeance(seance, demande)
    setEnCours(false)
    if (issue.fait) return fait(phrase)
    setAvertissements(issue.avertissements)
    setErreur(issue.erreur ?? null)
  }

  /** Changer de jour efface ce qui était dit du précédent. */
  const choisir = (iso: string) => {
    setAu(iso)
    setAvertissements([])
  }

  const decaler = (iso: string, confirme: boolean) =>
    void demander(
      { action: 'deplacer', au: iso, confirme },
      `« ${seance.titre} » est décalée au ${dateCourte(iso)}`,
    )

  return {
    jour,
    au,
    choisir,
    avertissements,
    erreur,
    enCours,
    journal,
    abandonnee: seance.statut === 'abandonnee',
    annulable: journal.some((c) => !c.annule),
    /** Au jour choisi ; quand l'appli a prévenu, le redemander, c'est confirmer. */
    decaler: () => decaler(au, avertissements.length > 0),
    /** D'un geste, à un jour proposé. */
    decalerAu: (iso: string) => {
      choisir(iso)
      decaler(iso, false)
    },
    /** Vers un autre jour que le sien, ou au même quand elle était abandonnée : c'est la reprendre. */
    aChanger: Boolean(au) && (au !== seance.date || seance.statut === 'abandonnee'),
    abandonner: () => void demander({ action: 'abandonner' }, `« ${seance.titre} » est abandonnée`),
    annuler: () => void demander({ action: 'annuler' }, `« ${seance.titre} » reprend sa place d’avant`),
  }
}
