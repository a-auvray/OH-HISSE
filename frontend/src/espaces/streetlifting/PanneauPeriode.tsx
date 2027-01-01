import { motion } from 'motion/react'
import { useEffect } from 'react'

import styles from './Calendrier.module.css'
import { COULEURS } from './periodes'
import periode from './Periodes.module.css'
import ui from './ui.module.css'
import { type Brouillon, usePeriode } from './usePeriode'

interface Props {
  brouillon: Brouillon
  fait: (phrase: string) => void
  fermer: () => void
}

/** Nommer, dater, colorer ou effacer une période. Aucune séance n'en dépend. */
export function PanneauPeriode({ brouillon, fait, fermer }: Props) {
  const p = usePeriode(brouillon, fait)

  useEffect(() => {
    const touche = (e: KeyboardEvent) => e.key === 'Escape' && fermer()
    window.addEventListener('keydown', touche)
    return () => window.removeEventListener('keydown', touche)
  }, [fermer])

  return (
    <>
      <motion.div
        className={styles.voile}
        onClick={fermer}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
      />
      <motion.aside
        className={`${ui.carte} ${styles.detail}`}
        role="dialog"
        aria-modal="true"
        aria-label={p.titre}
        initial={{ x: '105%' }}
        animate={{ x: 0 }}
        exit={{ x: '105%' }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      >
        <p className={ui.etiquette}>{p.quand}</p>
        <h2 className={ui.titre}>{p.titre}</h2>
        <form className={periode.formulaire} onSubmit={p.enregistrer}>
          <label>
            <span className={ui.etiquette}>Ce qui se passe</span>
            <input
              className={ui.champ}
              value={p.libelle}
              onChange={(e) => p.setLibelle(e.target.value)}
              placeholder="Pologne : pas de salle"
              maxLength={120}
              required
              autoFocus
            />
          </label>
          <div className={periode.dates}>
            <label>
              <span className={ui.etiquette}>Premier jour</span>
              <input
                className={ui.champ}
                type="date"
                required
                value={p.debut}
                onChange={(e) => p.setDebut(e.target.value)}
              />
            </label>
            <label>
              <span className={ui.etiquette}>Dernier jour</span>
              <input
                className={ui.champ}
                type="date"
                required
                min={p.debut}
                value={p.fin}
                onChange={(e) => p.setFin(e.target.value)}
              />
            </label>
          </div>
          <fieldset className={periode.couleurs}>
            <legend className={ui.etiquette}>Couleur</legend>
            {COULEURS.map((c) => (
              <label key={c.id} data-periode={c.id}>
                <input
                  type="radio"
                  name="couleur"
                  value={c.id}
                  checked={p.couleur === c.id}
                  onChange={() => p.setCouleur(c.id)}
                />
                <span className={periode.pastille} aria-hidden="true" />
                {c.libelle}
              </label>
            ))}
          </fieldset>
          <p className={periode.rassure}>
            C’est une note pour toi : les séances de ces jours ne bougent pas et rien n’est recalculé.
          </p>
          {p.erreur && (
            <p className={ui.erreur} role="alert">
              {p.erreur}
            </p>
          )}
          <div className={periode.boutons}>
            <button type="submit" className={ui.principal} disabled={p.enCours || p.incomplete}>
              Enregistrer
            </button>
            <button type="button" className={ui.bouton} onClick={fermer}>
              Fermer
            </button>
            {!p.neuve && (
              <button
                type="button"
                className={`${ui.bouton} ${ui.danger}`}
                data-confirme={p.aConfirmer || undefined}
                disabled={p.enCours}
                onClick={p.supprimer}
              >
                {p.aConfirmer ? 'Oui, supprimer la période' : 'Supprimer'}
              </button>
            )}
          </div>
        </form>
      </motion.aside>
    </>
  )
}
