import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router'

import { api, ECRITURE } from '../api/client'
import type { RappelEnCours } from '../api/types'
import { useTon } from '../themes/ton'
import styles from './Rappels.module.css'
import { heure, LIBELLES, type ChoixReport } from './textes'

const DIX_MINUTES = 600_000
const DUREE_MESSAGE = 5000
/** Le temps de lire la barre ; ensuite un thème peut la replier (data-replie). Seul Le large s'en sert. */
const LECTURE = 8000
/** Le même, une fois que la souris l'a quittée. */
const APRES_SOURIS = 1500

/**
 * Le rappel en attente, posé en bas à gauche de l'écran : une seule barre, même s'il y a plusieurs choses à rappeler.
 * Elle disparaît d'elle-même dès que c'est fait. Commune à tous les thèmes, dont elle prend les couleurs, de jour comme de soir.
 */
export function Rappel() {
  const [rappel, setRappel] = useState<RappelEnCours | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [deplie, setDeplie] = useState(false)
  const [replie, setReplie] = useState(false)
  const [tenue, setTenue] = useState(false)
  const lecture = useRef(LECTURE)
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

  // Lue, la barre se replie ; elle se rouvre sous la souris, au doigt ou au clavier, et pour un nouveau sujet.
  const sujets = rappel?.sections.map((s) => s.titre).join('\n') ?? ''
  const [vus, setVus] = useState(sujets)
  if (vus !== sujets) {
    setVus(sujets)
    setReplie(false)
  }
  useEffect(() => {
    if (!sujets || tenue || deplie) return
    const minuterie = window.setTimeout(() => setReplie(true), lecture.current)
    return () => window.clearTimeout(minuterie)
  }, [sujets, tenue, deplie])
  const tenir = () => {
    setTenue(true)
    setReplie(false)
  }
  const lacher = (delai: number) => {
    lecture.current = delai
    setTenue(false)
  }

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

  if (message) {
    return (
      <p className={styles.rappel} data-ton={ton} role="status">
        {message}
      </p>
    )
  }
  // Sur la page où il mène, un rappel n'a plus rien à dire : il ne ferait que la cacher.
  const sections = rappel?.sections.filter((s) => s.chemin !== pathname) ?? []
  if (!rappel || sections.length === 0) return null

  // Une ligne de détail se montre ; plusieurs se déplient : la barre ne doit pas cacher la page. « Poids à noter »
  // dit déjà tout.
  const detaillees = sections.filter((s) => s.genre !== 'saisie')
  const aDeplier = detaillees.some((s) => s.lignes.length > 1)

  return (
    <aside
      className={styles.rappel}
      data-ton={ton}
      data-deplie={deplie}
      data-replie={replie || undefined}
      data-titre={`${sections[0]!.titre}${sections.length > 1 ? `, et ${sections.length - 1} autre` : ''}`}
      aria-label="Rappel"
      onPointerEnter={tenir}
      onPointerLeave={(e) => lacher(e.pointerType === 'mouse' ? APRES_SOURIS : LECTURE)}
      onFocus={tenir}
      onBlur={() => lacher(APRES_SOURIS)}
    >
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
    </aside>
  )
}
