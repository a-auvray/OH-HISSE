import { useState } from 'react'

import type { SeancePrevue } from '../../api/types'
import { aujourdhui, dateCourte } from '../../commun/format'
import styles from './Decaler.module.css'
import { changerSeance, phraseDuJournal, type Reperee } from './changements'
import ui from './ui.module.css'

interface PropsDecaler {
  seance: Reperee & Pick<SeancePrevue, 'statut' | 'journal'>
  /** Un jour déjà choisi (la séance vient d'y être glissée) et ce que l'appli en dit. */
  proposition?: { au: string; avertissements: string[]; erreur?: string } | null
  /** Appelé après chaque changement enregistré, avec ce qui vient de se passer. */
  fait: (phrase: string) => void
}

/** Décaler, abandonner ou annuler, au clavier comme au doigt : le glisser du calendrier n'est qu'un raccourci. */
export function Decaler({ seance, proposition, fait }: PropsDecaler) {
  const jour = aujourdhui()
  const [au, setAu] = useState(proposition?.au ?? (seance.date > jour ? seance.date : jour))
  const [avertissements, setAvertissements] = useState(proposition?.avertissements ?? [])
  const [erreur, setErreur] = useState(proposition?.erreur ?? null)
  const [enCours, setEnCours] = useState(false)
  const abandonnee = seance.statut === 'abandonnee'
  const journal = seance.journal ?? []
  const annulable = journal.some((c) => !c.annule)

  async function demander(demande: Parameters<typeof changerSeance>[1], phrase: string) {
    setEnCours(true)
    setErreur(null)
    const issue = await changerSeance(seance, demande)
    setEnCours(false)
    if (issue.fait) return fait(phrase)
    setAvertissements(issue.avertissements)
    setErreur(issue.erreur ?? null)
  }

  const decaler = (confirme: boolean) =>
    void demander(
      { action: 'deplacer', au, confirme },
      `« ${seance.titre} » est décalée au ${dateCourte(au)}`,
    )

  return (
    <div className={styles.decaler}>
      {!abandonnee && (
        <form
          className={styles.ligne}
          onSubmit={(e) => {
            e.preventDefault()
            decaler(avertissements.length > 0)
          }}
        >
          <label>
            <span className={ui.etiquette}>Décaler au</span>
            <input
              className={ui.champ}
              type="date"
              required
              min={jour}
              value={au}
              onChange={(e) => {
                setAu(e.target.value)
                setAvertissements([])
              }}
            />
          </label>
          <button
            type="submit"
            className={`${ui.bouton} ${styles.bouton}`}
            disabled={enCours || !au || au === seance.date}
          >
            {avertissements.length > 0 ? 'Décaler quand même' : 'Décaler'}
          </button>
        </form>
      )}
      {avertissements.length > 0 && (
        <ul className={styles.avertissements} role="alert">
          {avertissements.map((phrase) => (
            <li key={phrase}>{phrase}</li>
          ))}
        </ul>
      )}
      {erreur && (
        <p className={ui.erreur} role="alert">
          {erreur}
        </p>
      )}
      <div className={styles.ligne}>
        {!abandonnee && (
          <button
            type="button"
            className={`${ui.bouton} ${ui.danger} ${styles.bouton}`}
            disabled={enCours}
            onClick={() => void demander({ action: 'abandonner' }, `« ${seance.titre} » est abandonnée`)}
          >
            Abandonner la séance
          </button>
        )}
        {annulable && (
          <button
            type="button"
            className={`${ui.bouton} ${styles.bouton}`}
            disabled={enCours}
            onClick={() =>
              void demander({ action: 'annuler' }, `« ${seance.titre} » reprend sa place d’avant`)
            }
          >
            Annuler le dernier changement
          </button>
        )}
      </div>
      {journal.length > 0 && (
        <ul className={styles.journal} aria-label="Changements de cette séance">
          {journal.map((c) => (
            <li key={c.fait_le} data-annule={c.annule || undefined}>
              {phraseDuJournal(c)}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
