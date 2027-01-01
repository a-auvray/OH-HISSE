import { useIsPresent } from 'motion/react'
import { type CSSProperties, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, NavLink, useLocation, useNavigate } from 'react-router'

import { espaceParId, type IdEspace } from '../../espaces/espaces'
import { OPPOSE } from '../../navigation/directions'
import { PlaceDuRappel } from '../../rappels/PlaceDuRappel'
import type { PropsCoque } from '../espacesCommuns'
import { noterGeste, retourASouffler } from './accueil/indices'
import { estVide } from './accueil/prises'
import { useNonEnregistre } from './accueil/useNonEnregistre'
import { rameneDe, useTirage } from './accueil/useTirage'
import { cadrageDe } from './cadrages'
import styles from './Coque.module.css'
import { useMouillage } from './hors-espace/useMouillage'
import type { Lieu } from './monde/monde'
import { useMonde } from './monde/useMonde'
import { surPolice } from './polices'

const FLECHE = { haut: '↑', bas: '↓', gauche: '←', droite: '→' } as const
const TOUCHE = { ArrowUp: 'haut', ArrowDown: 'bas', ArrowLeft: 'gauche', ArrowRight: 'droite' } as const
/** De quel côté tirer la page : à l'opposé de là où l'on va. */
const TIRER = { haut: 'vers le bas', bas: 'vers le haut', gauche: 'vers la droite', droite: 'vers la gauche' }
/** Le geste se souffle une fois la page lue, et pas longtemps. */
const SOUFFLE = { apres: 1800, dure: 7000 }

/**
 * Vrai si la touche ne doit pas faire quitter la page : on écrit, une fenêtre ou les réglages sont ouverts,
 * ou une séance est commencée dans la saisie, où Échap et les flèches servent.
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
 * ouvert, et le chemin du retour. Échap, ou la flèche opposée, ramène à l'accueil ;
 * comme le geste inverse de celui qui y a mené, en tirant la page par n'importe quel endroit vide.
 */
export function Coque({ espace, titre, onglets, entete, children }: PropsCoque) {
  const { pathname } = useLocation()
  const naviguer = useNavigate()
  const cadrage = cadrageDe(pathname)
  // Hors des espaces (compte, succès, classements, rappels), la page a son mouillage.
  const ici: IdEspace = cadrage.mouillage ?? (espace as IdEspace)
  const lieu: Lieu = cadrage.mouillage || pathname.startsWith(`/${espace}`) ? ici : 'accueil'
  useMonde(lieu, cadrage)
  const cadre = useRef<HTMLElement>(null)
  useMouillage(cadre, cadrage.mouillage)

  /** La page qui part reste à l'écran le temps du voyage, sans répondre au clavier. */
  const presente = useIsPresent()
  const retour = OPPOSE[espaceParId(ici).direction]

  const { noter, reste } = useNonEnregistre()
  /** Le bon geste, mais un formulaire attend : la page résiste et le dit. */
  const [retenue, setRetenue] = useState(false)
  const { tirage, gestes } = useTirage<'/'>({
    lisible: true,
    page: cadre,
    libre: (e) => {
      if (!presente || !estVide(e)) return false
      setRetenue(reste())
      return true
    },
    vers: (axe, sens) => (rameneDe(ici, axe, sens) && !retenue ? '/' : null),
    partir: (chemin) => {
      noterGeste('rentrer')
      void naviguer(chemin)
    },
  })
  const souffle = useSouffle(presente)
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
    const oublier = surPolice(placer)
    window.addEventListener('resize', placer)
    return () => {
      oublier()
      window.removeEventListener('resize', placer)
    }
  }, [pathname])

  return (
    <main
      ref={cadre}
      className={styles.coque}
      data-espace={espace}
      data-plein={cadrage.plein || undefined}
      data-seule={cadrage.mouillage && ''}
      data-sens={retour === 'gauche' || retour === 'droite' ? 'x' : 'y'}
      data-tire={tirage ? '' : undefined}
      style={{ '--force': tirage?.cap ? tirage.force : 0 } as CSSProperties}
      onFocus={noter}
      {...gestes}
    >
      <header className={styles.entete} data-zone>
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
        <PlaceDuRappel className={styles.rappel} />
        <Link
          to="/"
          className={styles.retour}
          data-encre="clair"
          data-largue={(tirage?.cap && tirage.force >= 1) || undefined}
          aria-label="Retour à l’accueil"
        >
          Accueil <kbd aria-hidden="true">{FLECHE[retour]}</kbd>
          {souffle && !tirage && (
            <span className={styles.souffle} aria-hidden="true">
              Ou tire la page {TIRER[retour]}
            </span>
          )}
        </Link>
      </header>
      {/* La page s'en va sous la main : ce qu'elle répond reste à l'écran. */}
      {(tirage?.cap || (tirage && retenue)) &&
        createPortal(
          <p className={`${styles.bulle} ${styles.reponse}`} aria-hidden="true">
            {retenue ? (
              <em>Enregistre d’abord ce que tu as écrit</em>
            ) : (
              <em data-attend={tirage.force < 1 || undefined}>Lâche pour rentrer</em>
            )}
          </p>,
          document.body,
        )}
      <div className={styles.contenu} data-zone key={cadrage.plein ? pathname : undefined}>
        {children}
      </div>
    </main>
  )
}

/** Vrai le temps de souffler le geste du retour, sur la toute première page ouverte. */
function useSouffle(presente: boolean): boolean {
  const [nouveau] = useState(retourASouffler)
  const [montre, setMontre] = useState(false)
  useEffect(() => {
    if (!nouveau || !presente) return
    const debut = setTimeout(() => {
      noterGeste('rentrer')
      setMontre(true)
    }, SOUFFLE.apres)
    const fin = setTimeout(() => setMontre(false), SOUFFLE.apres + SOUFFLE.dure)
    return () => {
      clearTimeout(debut)
      clearTimeout(fin)
    }
  }, [nouveau, presente])
  return montre
}
