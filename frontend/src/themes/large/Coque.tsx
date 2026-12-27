import { useIsPresent } from 'motion/react'
import { useEffect, useLayoutEffect, useRef } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router'

import { espaceParId, type IdEspace } from '../../espaces/espaces'
import { OPPOSE } from '../../navigation/directions'
import type { PropsCoque } from '../espacesCommuns'
import { cadrageDe } from './cadrages'
import styles from './Coque.module.css'
import type { Lieu } from './monde/monde'
import { useMonde } from './monde/useMonde'

const FLECHE = { haut: '↑', bas: '↓', gauche: '←', droite: '→' } as const
const TOUCHE = { ArrowUp: 'haut', ArrowDown: 'bas', ArrowLeft: 'gauche', ArrowRight: 'droite' } as const

/**
 * Vrai si la touche ne doit pas faire quitter la page : on écrit, une fenêtre ou les réglages sont ouverts,
 * ou une séance est commencée dans la saisie, et elle serait perdue.
 */
function occupe(e: KeyboardEvent): boolean {
  const el = e.target as HTMLElement | null
  return (
    e.defaultPrevented ||
    e.altKey ||
    e.ctrlKey ||
    e.metaKey ||
    !!el?.closest?.('input, textarea, select, [contenteditable], [role="dialog"], [role="radiogroup"]') ||
    !!document.querySelector('[role="dialog"], [aria-modal="true"], [data-panneau], form[data-saisie]')
  )
}

/**
 * La coque du Large : le titre et les onglets peints à même le monde, un bout de cordage sous l'onglet
 * ouvert, et le chemin du retour. Échap, ou la flèche opposée, ramène à l'accueil.
 */
export function Coque({ espace, titre, onglets, entete, children }: PropsCoque) {
  const { pathname } = useLocation()
  const naviguer = useNavigate()
  const cadrage = cadrageDe(pathname)
  // Hors des espaces (compte, succès, classements), la page est posée devant l'accueil.
  const lieu: Lieu = pathname.startsWith(`/${espace}`) ? (espace as IdEspace) : 'accueil'
  useMonde(lieu, cadrage)

  /** La page qui part reste à l'écran le temps du voyage, sans répondre au clavier. */
  const presente = useIsPresent()
  const retour = OPPOSE[espaceParId(espace).direction]
  useEffect(() => {
    if (!presente) return
    const auClavier = (e: KeyboardEvent) => {
      // Une touche tenue vient souvent de la page d'avant : elle ne traverse pas l'appli dans l'élan.
      if (e.repeat || occupe(e)) return
      const sens = TOUCHE[e.key as keyof typeof TOUCHE] as (typeof TOUCHE)[keyof typeof TOUCHE] | undefined
      // Les flèches haut et bas font défiler une page longue : elles ne ramènent que depuis une page entière.
      const vertical = sens === 'haut' || sens === 'bas'
      if (e.key === 'Escape' || (sens === retour && !(vertical && !cadrage.plein))) {
        e.preventDefault()
        void naviguer('/')
      }
    }
    window.addEventListener('keydown', auClavier)
    return () => window.removeEventListener('keydown', auClavier)
  }, [naviguer, retour, cadrage.plein, presente])

  const barre = useRef<HTMLElement>(null)
  const corde = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const placer = () => {
      const actif = barre.current?.querySelector<HTMLElement>('[aria-current="page"]')
      if (!corde.current) return
      corde.current.style.opacity = actif ? '1' : '0'
      if (actif)
        corde.current.style.transform = `translateX(${actif.offsetLeft}px) scaleX(${actif.offsetWidth / 100})`
    }
    placer()
    void document.fonts?.ready.then(placer)
    window.addEventListener('resize', placer)
    return () => window.removeEventListener('resize', placer)
  }, [pathname])

  return (
    <main className={styles.coque} data-espace={espace} data-plein={cadrage.plein || undefined}>
      <header className={styles.entete}>
        <h1 className={styles.titre} data-encre="clair">
          {titre}
        </h1>
        {onglets.length > 0 && (
          <nav className={styles.onglets} aria-label={titre} ref={barre}>
            {onglets.map((o) => (
              <NavLink key={o.chemin} to={o.chemin} end={o.fin} className={styles.onglet} data-encre="clair">
                {o.libelle}
              </NavLink>
            ))}
            <i ref={corde} className={styles.corde} aria-hidden="true" />
          </nav>
        )}
        {entete}
        <Link to="/" className={styles.retour} data-encre="clair" aria-label="Retour à l’accueil">
          Accueil <kbd aria-hidden="true">{FLECHE[retour]}</kbd>
        </Link>
      </header>
      <div className={styles.contenu} key={cadrage.plein ? pathname : undefined}>
        {children}
      </div>
    </main>
  )
}
