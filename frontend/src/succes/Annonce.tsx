import { useCallback, useContext, useEffect, useState } from 'react'
import { Link } from 'react-router'

import { api, ECRITURE } from '../api/client'
import { ContexteTheme } from '../themes/contexte'
import { Metaux } from '../themes/large/hors-espace/Medaille'
import { Insigne } from './Insigne'
import type { Succes } from './outils'
import styles from './Succes.module.css'

const AFFICHES = 3

/**
 * Annonce les succès tout juste obtenus : à l'ouverture, puis après chaque enregistrement. La tempête n'y passe
 * jamais : elle a son propre clin d'œil, et ne s'annonce pas comme un exploit.
 */
export function Annonce() {
  const large = useContext(ContexteTheme)?.id === 'large'
  const [nouveaux, setNouveaux] = useState<Succes[]>([])

  const verifier = useCallback(async () => {
    try {
      const { data } = await api.GET('/api/succes')
      if (data) setNouveaux(data.succes.filter((s) => s.nouveau && s.affichage !== 'secret'))
    } catch {
      // Pas d'annonce sans serveur : la vitrine les montrera plus tard.
    }
  }, [])

  useEffect(() => {
    let attente = window.setTimeout(() => void verifier(), 0)
    const apresEcriture = () => {
      window.clearTimeout(attente)
      attente = window.setTimeout(() => void verifier(), 400)
    }
    window.addEventListener(ECRITURE, apresEcriture)
    return () => {
      window.clearTimeout(attente)
      window.removeEventListener(ECRITURE, apresEcriture)
    }
  }, [verifier])

  const fermer = useCallback(() => {
    const ids = nouveaux.map((s) => s.id)
    setNouveaux([])
    void api.POST('/api/succes/vus', { body: { ids } }).catch(() => undefined)
  }, [nouveaux])

  // Au large, l'annonce est une petite scène : Échap la referme, avant que la page ne s'en serve pour partir.
  const ouverte = nouveaux.length > 0
  useEffect(() => {
    if (!large || !ouverte) return
    const auClavier = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.querySelector('[role="dialog"]')) return
      e.preventDefault()
      e.stopPropagation()
      fermer()
    }
    window.addEventListener('keydown', auClavier, true)
    return () => window.removeEventListener('keydown', auClavier, true)
  }, [large, ouverte, fermer])

  if (nouveaux.length === 0) return null
  return (
    <aside className={styles.annonce} role="status" data-nombre={Math.min(nouveaux.length, AFFICHES)}>
      {large && <Metaux />}
      <strong>{nouveaux.length === 1 ? 'Nouveau succès' : `${nouveaux.length} nouveaux succès`}</strong>
      <ul>
        {nouveaux.slice(0, AFFICHES).map((s) => (
          <li key={s.id} data-neuf>
            <Insigne succes={s} />
            <span>{s.nom}</span>
          </li>
        ))}
      </ul>
      {nouveaux.length > AFFICHES && <p className={styles.doux}>et {nouveaux.length - AFFICHES} autres</p>}
      <div className={styles.actions}>
        <Link className={styles.bouton} to="/succes" onClick={fermer}>
          Voir
        </Link>
        <button type="button" className={styles.bouton} onClick={fermer}>
          Fermer
        </button>
      </div>
    </aside>
  )
}
