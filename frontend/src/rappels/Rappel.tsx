import { type ReactNode, useCallback, useContext, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useLocation } from 'react-router'

import { api, ECRITURE } from '../api/client'
import type { RappelEnCours } from '../api/types'
import { ContexteTheme } from '../themes/contexte'
import { useTon } from '../themes/ton'
import { Fanion, Reponse } from './Fanion'
import { usePlace } from './place'
import styles from './Rappels.module.css'
import { heure, LIBELLES, type ChoixReport } from './textes'

const DIX_MINUTES = 600_000
const DUREE_MESSAGE = 5000

/**
 * Le rappel en attente, posé en bas à gauche de l'écran : une seule barre, même s'il y a plusieurs choses à rappeler.
 * Elle disparaît d'elle-même dès que c'est fait. Une page qui lui garde une place (place.ts) l'a en fanion, chez elle. Commune à tous les thèmes, dont elle prend les couleurs, de jour comme de soir.
 */
export function Rappel() {
  const [rappel, setRappel] = useState<RappelEnCours | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [deplie, setDeplie] = useState(false)
  const place = usePlace()
  const large = useContext(ContexteTheme)?.id === 'large'
  const [ton] = useTon()
  const { pathname } = useLocation()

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

  // Pile à l'heure annoncée par le serveur, si elle vient avant le passage régulier : après, Windows le notifierait.
  // Chaque réponse relance le calcul, même si l'heure annoncée n'a pas changé.
  useEffect(() => {
    if (!rappel) return
    const dans = new Date(rappel.prochain).getTime() - Date.now() + 1000
    if (dans <= 0 || dans > DIX_MINUTES) return
    const minuterie = window.setTimeout(() => void verifier(), dans)
    return () => window.clearTimeout(minuterie)
  }, [rappel, verifier])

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
      if (!data) throw new Error('refusé')
      setMessage(
        data.revient_le ? `Le rappel revient ${heure(data.revient_le)}.` : 'Plus de rappel aujourd’hui.',
      )
    } catch {
      setMessage('Ça n’a pas marché : rien n’est reporté. Réessaie dans un instant.')
    }
    await verifier()
  }

  async function ecarter() {
    await api.POST('/api/rappels/vu').catch(() => undefined)
    await verifier()
  }

  // Au large, chaque page garde une place au rappel : le temps qu'elle arrive, il attend.
  if (large && !place) return null
  if (message)
    return place ? (
      createPortal(<Reponse>{message}</Reponse>, place)
    ) : (
      <p className={styles.rappel} data-ton={ton} role="status">
        {message}
      </p>
    )
  // Sur la page où il mène, un rappel n'a plus rien à dire : il ne ferait que la cacher.
  const sections = rappel?.sections.filter((s) => s.chemin !== pathname) ?? []
  if (!rappel || sections.length === 0) return null

  // Une ligne de détail se montre ; plusieurs se déplient : la barre ne doit pas cacher la page. « Poids à noter »
  // dit déjà tout.
  const detaillees = sections.filter((s) => s.genre !== 'saisie')
  const aDeplier = detaillees.some((s) => s.lignes.length > 1)

  const contenu: ReactNode = (
    <>
      <ul className={styles.sujets}>
        {sections.map((s) => (
          <li key={s.genre} data-genre={s.genre}>
            <Link to={s.chemin}>{s.titre}</Link>
            {detaillees.includes(s) && (deplie || s.lignes.length === 1) && (
              <ul className={styles.detail}>
                {s.lignes.map((ligne, n) => (
                  <li key={n}>{ligne}</li>
                ))}
              </ul>
            )}
            {s.alerte && <span className={styles.alerte}>{s.alerte}</span>}
          </li>
        ))}
      </ul>
      <div className={styles.actions}>
        {aDeplier && (
          <button type="button" aria-expanded={deplie} onClick={() => setDeplie(!deplie)}>
            {deplie ? 'Réduire' : 'Détail'}
          </button>
        )}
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
    </>
  )
  // La clé le replie quand on change de page.
  if (place)
    return createPortal(
      <Fanion key={pathname} titres={sections.map((s) => s.titre)}>
        {contenu}
      </Fanion>,
      place,
    )
  return (
    <aside className={styles.rappel} data-ton={ton} data-deplie={deplie} aria-label="Rappel">
      {contenu}
    </aside>
  )
}
