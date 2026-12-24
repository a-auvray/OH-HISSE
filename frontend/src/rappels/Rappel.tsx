import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'

import { api, ECRITURE } from '../api/client'
import type { RappelEnCours } from '../api/types'
import { useTon } from '../themes/ton'
import styles from './Rappels.module.css'
import { heure, LIBELLES, type ChoixReport } from './textes'

const DIX_MINUTES = 600_000
const DUREE_MESSAGE = 5000

/**
 * Le rappel en attente, posé en bas à gauche de l'écran : une seule barre, même s'il y a plusieurs choses à rappeler.
 * Elle disparaît d'elle-même dès que c'est fait. Commune à tous les thèmes, dont elle prend les couleurs, de jour comme de soir.
 */
export function Rappel() {
  const [rappel, setRappel] = useState<RappelEnCours | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [ton] = useTon()

  const verifier = useCallback(async () => {
    try {
      const { data } = await api.GET('/api/rappels')
      if (data) setRappel(data)
    } catch {
      // Sans serveur, pas de rappel ; on réessaie au prochain passage.
    }
  }, [])

  // À l'ouverture, après un enregistrement, et quand on revient sur l'appli.
  useEffect(() => {
    let attente = window.setTimeout(() => void verifier(), 0)
    const bientot = () => {
      window.clearTimeout(attente)
      attente = window.setTimeout(() => void verifier(), 400)
    }
    const auRetour = () => {
      if (document.visibilityState === 'visible') bientot()
    }
    const regulier = window.setInterval(() => void verifier(), DIX_MINUTES)
    window.addEventListener(ECRITURE, bientot)
    document.addEventListener('visibilitychange', auRetour)
    return () => {
      window.clearTimeout(attente)
      window.clearInterval(regulier)
      window.removeEventListener(ECRITURE, bientot)
      document.removeEventListener('visibilitychange', auRetour)
    }
  }, [verifier])

  // Pile à l'heure annoncée par le serveur, si elle vient avant le passage régulier.
  const prochain = rappel?.prochain
  useEffect(() => {
    if (!prochain) return
    const dans = new Date(prochain).getTime() - Date.now() + 1000
    if (dans <= 0 || dans > DIX_MINUTES) return
    const minuterie = window.setTimeout(() => void verifier(), dans)
    return () => window.clearTimeout(minuterie)
  }, [prochain, verifier])

  // Sous tes yeux : Windows n'a pas à le notifier en plus.
  const enAttente = (rappel?.sections.length ?? 0) > 0
  useEffect(() => {
    if (enAttente && document.visibilityState === 'visible') {
      void api.POST('/api/rappels/montre').catch(() => undefined)
    }
  }, [enAttente, rappel])

  useEffect(() => {
    if (!message) return
    const minuterie = window.setTimeout(() => setMessage(null), DUREE_MESSAGE)
    return () => window.clearTimeout(minuterie)
  }, [message])

  async function reporter(choix: ChoixReport) {
    try {
      const { data } = await api.POST('/api/rappels/reporter', { body: { choix } })
      if (!data) return
      setMessage(
        data.revient_le ? `Le rappel revient ${heure(data.revient_le)}.` : 'Plus de rappel aujourd’hui.',
      )
    } catch {
      setMessage('Le serveur ne répond pas : rien n’est reporté.')
    }
    await verifier()
  }

  async function ecarter() {
    await api.POST('/api/rappels/vu').catch(() => undefined)
    await verifier()
  }

  if (message) {
    return (
      <p className={styles.rappel} data-ton={ton} role="status">
        {message}
      </p>
    )
  }
  if (!rappel || !enAttente) return null

  return (
    <aside className={styles.rappel} data-ton={ton} aria-label="Rappel">
      <ul className={styles.sujets}>
        {rappel.sections.map((s) => (
          <li key={s.genre} data-genre={s.genre}>
            <Link to={s.chemin}>{s.titre}</Link>
            {/* « Poids et sommeil à noter » dit déjà tout : la barre reste sur une ligne. */}
            {s.genre !== 'saisie' && <span className={styles.detail}>{s.lignes.join(' · ')}</span>}
            {s.alerte && <span className={styles.alerte}>{s.alerte}</span>}
          </li>
        ))}
      </ul>
      <div className={styles.actions}>
        {rappel.reports.map(({ choix }) => (
          <button key={choix} type="button" onClick={() => void reporter(choix)}>
            {LIBELLES[choix]}
          </button>
        ))}
        <button
          type="button"
          aria-label="C’est vu, ne plus rappeler"
          title="C’est vu"
          onClick={() => void ecarter()}
        >
          ×
        </button>
      </div>
    </aside>
  )
}
