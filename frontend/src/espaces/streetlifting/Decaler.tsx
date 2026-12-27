import { phraseDuJournal } from './changements'
import styles from './Decaler.module.css'
import ui from './ui.module.css'
import { type PropsDecaler, useDecaler } from './useDecaler'

/** Décaler, abandonner ou annuler, au clavier comme au doigt : le glisser du calendrier n'est qu'un raccourci. */
export function Decaler(props: PropsDecaler) {
  const d = useDecaler(props)
  const prevenu = d.avertissements.length > 0

  return (
    <div className={styles.decaler}>
      {!d.abandonnee && (
        <form
          className={styles.ligne}
          onSubmit={(e) => {
            e.preventDefault()
            d.decaler()
          }}
        >
          <label>
            <span className={ui.etiquette}>Décaler au</span>
            <input
              className={ui.champ}
              type="date"
              required
              min={d.jour}
              value={d.au}
              onChange={(e) => d.choisir(e.target.value)}
            />
          </label>
          <button
            type="submit"
            className={`${ui.bouton} ${styles.bouton}`}
            disabled={d.enCours || !d.au || d.au === props.seance.date}
          >
            {prevenu ? 'Décaler quand même' : 'Décaler'}
          </button>
        </form>
      )}
      {prevenu && (
        <ul className={styles.avertissements} role="alert">
          {d.avertissements.map((phrase) => (
            <li key={phrase}>{phrase}</li>
          ))}
        </ul>
      )}
      {d.erreur && (
        <p className={ui.erreur} role="alert">
          {d.erreur}
        </p>
      )}
      <div className={styles.ligne}>
        {!d.abandonnee && (
          <button
            type="button"
            className={`${ui.bouton} ${ui.danger} ${styles.bouton}`}
            disabled={d.enCours}
            onClick={d.abandonner}
          >
            Abandonner la séance
          </button>
        )}
        {d.annulable && (
          <button
            type="button"
            className={`${ui.bouton} ${styles.bouton}`}
            disabled={d.enCours}
            onClick={d.annuler}
          >
            Annuler le dernier changement
          </button>
        )}
      </div>
      {d.journal.length > 0 && (
        <ul className={styles.journal} aria-label="Changements de cette séance">
          {d.journal.map((c) => (
            <li key={c.fait_le} data-annule={c.annule || undefined}>
              {phraseDuJournal(c)}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
