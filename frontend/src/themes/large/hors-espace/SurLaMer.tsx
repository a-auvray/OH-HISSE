import { type ReactNode, useEffect, useLayoutEffect, useRef } from 'react'

import { useTheme } from '../../contexte'
import { monde } from '../monde/monde'
import { surPolice } from '../polices'
import styles from './SurLaMer.module.css'

/** Largeur du titre, en pixels d'un écran de 1920 × 940. */
const LARGEUR = { sous: 1310, cote: 760 } as const

/**
 * Les pages d'avant l'appli (connexion, lien d'invitation) : déjà la côte, à l'heure qu'il est. Le titre
 * se hisse hors de l'eau, son reflet dessous ; le formulaire est posé dans la mer, ou à côté du titre
 * quand il est long. Rien ici ne parle au serveur : c'est une façade.
 */
export default function SurLaMer({
  lignes,
  phrase,
  place = 'sous',
  children,
}: {
  lignes: readonly string[]
  phrase?: string
  place?: 'sous' | 'cote'
  children: ReactNode
}) {
  const { animation } = useTheme()
  const page = useRef<HTMLElement>(null)
  const titre = useRef<HTMLHeadingElement>(null)
  const texte = lignes.join('\n')

  useEffect(() => {
    monde.installer(animation)
  }, [animation])

  useLayoutEffect(() => {
    // Un formulaire long se lit devant une mer un peu assourdie ; la connexion laisse le monde à nu.
    monde.aller('accueil', { voile: place === 'cote' ? 0.4 : 0 })
    return page.current ? monde.monter(page.current, 'accueil') : undefined
  }, [place])

  useLayoutEffect(() => {
    const el = titre.current
    if (!el) return
    const poser = () => {
      const rangs = [...el.querySelectorAll<HTMLElement>('[data-ligne]')]
      el.style.setProperty('--taille', '1')
      const u = Math.min(window.innerWidth / 1920, window.innerHeight / 940)
      const large = Math.max(1, ...rangs.map((l) => l.scrollWidth))
      // Sur un écran étroit, le titre prend la largeur qu'il y a.
      const voulu = window.innerWidth < 900 ? window.innerWidth * 0.88 : LARGEUR[place] * u
      el.style.setProperty('--taille', (voulu / large).toFixed(4))
      monde.poserTitre(rangs)
    }
    poser()
    const oublier = surPolice(poser)
    window.addEventListener('resize', poser)
    return () => {
      oublier()
      window.removeEventListener('resize', poser)
      monde.poserTitre([])
    }
  }, [texte, place])

  return (
    <main ref={page} className={styles.page} data-accueil data-place={place}>
      <div className={styles.heros} data-k="1.15" data-encre="clair">
        <h1 className={styles.titre} ref={titre} aria-label={lignes.join(' ')}>
          {texte.split('\n').map((l) => (
            <span className={styles.ligne} data-ligne key={l}>
              <b data-mots>{l}</b>
            </span>
          ))}
        </h1>
      </div>
      {phrase && (
        <p className={styles.phrase} data-k="1" data-encre="clair">
          {phrase}
        </p>
      )}
      <div className={styles.fond} data-k="1.3">
        {children}
      </div>
    </main>
  )
}
