import { useState } from 'react'

import { api } from '../../api/client'
import { messageErreur } from '../../api/types'
import styles from './Blocs.module.css'
import ui from './ui.module.css'

/**
 * Le chemin d'un bloc au suivant : copier tous ses blocs avec les consignes, demander la suite à une IA, coller
 * sa réponse. Le message contient le format exact, pour que le retour s'importe du premier coup.
 */
export function PourIA() {
  const [etat, setEtat] = useState<string | null>(null)
  // Si le navigateur refuse le presse-papiers, le message est montré pour être copié à la main.
  const [aCopier, setACopier] = useState<string | null>(null)

  async function copier() {
    setEtat(null)
    setACopier(null)
    try {
      const { data, error } = await api.GET('/api/streetlifting/blocs/pour-ia')
      if (!data) {
        setEtat(messageErreur(error, 'Lecture impossible.'))
        return
      }
      try {
        await navigator.clipboard.writeText(data.message)
        setEtat('Message copié. Colle-le à ton IA, puis écris ta demande à l’endroit indiqué.')
      } catch {
        setACopier(data.message)
        setEtat('Le navigateur refuse la copie automatique : sélectionne le texte ci-dessous et copie-le.')
      }
    } catch {
      setEtat('Le serveur ne répond pas. Réessaie dans un instant.')
    }
  }

  return (
    <div className={styles.pourIA}>
      <p>
        <strong>Préparer la suite avec une IA.</strong> Le message contient tous tes blocs, ce que tu as déjà
        fait et le format à respecter. Colle la réponse ici : les blocs sont ajoutés ou remplacés, les séances
        faites restent.
      </p>
      <button type="button" className={ui.bouton} onClick={() => void copier()}>
        Copier le message pour l’IA
      </button>
      {etat && <p role="status">{etat}</p>}
      {aCopier && (
        <textarea
          className={`${ui.champ} ${styles.texte}`}
          aria-label="Message pour l’IA"
          readOnly
          rows={8}
          value={aCopier}
          onFocus={(e) => e.target.select()}
        />
      )}
    </div>
  )
}
