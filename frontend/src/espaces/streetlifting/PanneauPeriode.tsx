import { motion } from 'motion/react'
import { type FormEvent, useEffect, useState } from 'react'

import { api } from '../../api/client'
import { messageErreur, type PeriodeColoree } from '../../api/types'
import styles from './Calendrier.module.css'
import { type Couleur, COULEURS, datesDe } from './periodes'
import periode from './Periodes.module.css'
import ui from './ui.module.css'

export type Brouillon = Pick<PeriodeColoree, 'debut' | 'fin'> & Partial<PeriodeColoree>

interface Props {
  /** Sans `id` : une période à créer. */
  brouillon: Brouillon
  fait: (phrase: string) => void
  fermer: () => void
}

/** Nommer, dater, colorer ou effacer une période. Aucune séance n'en dépend. */
export function PanneauPeriode({ brouillon, fait, fermer }: Props) {
  const { id } = brouillon
  const [libelle, setLibelle] = useState(brouillon.libelle ?? '')
  const [debut, setDebut] = useState(brouillon.debut)
  const [fin, setFin] = useState(brouillon.fin)
  const [couleur, setCouleur] = useState<Couleur>(brouillon.couleur ?? 'turquoise')
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [aConfirmer, setAConfirmer] = useState(false)

  useEffect(() => {
    const touche = (e: KeyboardEvent) => e.key === 'Escape' && fermer()
    window.addEventListener('keydown', touche)
    return () => window.removeEventListener('keydown', touche)
  }, [fermer])

  async function demander(appel: () => Promise<{ error?: unknown; response: Response }>, phrase: string) {
    setEnCours(true)
    setErreur(null)
    try {
      const { error, response } = await appel()
      if (response.ok) return fait(phrase)
      setErreur(messageErreur(error))
    } catch {
      setErreur('Impossible de joindre l’application : rien n’a changé.')
    }
    setEnCours(false)
  }

  function enregistrer(e: FormEvent) {
    e.preventDefault()
    const body = { debut, fin, libelle: libelle.trim(), couleur }
    void demander(
      () =>
        id === undefined
          ? api.POST('/api/streetlifting/periodes', { body })
          : api.PUT('/api/streetlifting/periodes/{periode_id}', {
              params: { path: { periode_id: id } },
              body,
            }),
      `« ${body.libelle} » est ${id === undefined ? 'coloriée' : 'modifiée'} : ${datesDe(body)}`,
    )
  }

  function supprimer() {
    if (id === undefined) return
    if (!aConfirmer) return setAConfirmer(true)
    void demander(
      () => api.DELETE('/api/streetlifting/periodes/{periode_id}', { params: { path: { periode_id: id } } }),
      `« ${brouillon.libelle} » est effacée du calendrier`,
    )
  }

  const titre = id === undefined ? 'Nouvelle période' : 'Modifier la période'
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
        className={`${ui.carte} ${styles.detail} ${periode.panneau}`}
        data-periode={couleur}
        role="dialog"
        aria-modal="true"
        aria-label={titre}
        initial={{ x: '105%' }}
        animate={{ x: 0 }}
        exit={{ x: '105%' }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      >
        <p className={`${ui.etiquette} ${styles.quand}`}>
          {fin >= debut ? datesDe({ debut, fin }) : 'Dates à revoir'}
        </p>
        <h2 className={ui.titre}>{titre}</h2>
        <form className={periode.formulaire} onSubmit={enregistrer}>
          <label>
            <span className={ui.etiquette}>Ce qui se passe</span>
            <input
              className={ui.champ}
              value={libelle}
              onChange={(e) => setLibelle(e.target.value)}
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
                value={debut}
                onChange={(e) => setDebut(e.target.value)}
              />
            </label>
            <label>
              <span className={ui.etiquette}>Dernier jour</span>
              <input
                className={ui.champ}
                type="date"
                required
                min={debut}
                value={fin}
                onChange={(e) => setFin(e.target.value)}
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
                  checked={couleur === c.id}
                  onChange={() => setCouleur(c.id)}
                />
                <span className={periode.pastille} aria-hidden="true" />
                {c.libelle}
              </label>
            ))}
          </fieldset>
          <p className={periode.rassure}>
            C’est une note pour toi : les séances de ces jours ne bougent pas et rien n’est recalculé.
          </p>
          {erreur && (
            <p className={ui.erreur} role="alert">
              {erreur}
            </p>
          )}
          <div className={periode.boutons}>
            <button
              type="submit"
              className={`${ui.principal} ${styles.principal}`}
              disabled={enCours || !libelle.trim() || !debut || !fin || fin < debut}
            >
              Enregistrer
            </button>
            <button type="button" className={`${ui.bouton} ${styles.bouton}`} onClick={fermer}>
              Fermer
            </button>
            {id !== undefined && (
              <button
                type="button"
                className={`${ui.bouton} ${ui.danger} ${styles.bouton}`}
                data-confirme={aConfirmer || undefined}
                disabled={enCours}
                onClick={supprimer}
              >
                {aConfirmer ? 'Oui, supprimer la période' : 'Supprimer'}
              </button>
            )}
          </div>
        </form>
      </motion.aside>
    </>
  )
}
