import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router'

import { useTheme } from './contexte'
import styles from './Selecteur.module.css'
import { useTon } from './ton'
import type { NiveauAnimation } from './types'

const NIVEAUX: readonly { id: NiveauAnimation; libelle: string; aide: string }[] = [
  { id: 'cinema', libelle: 'Cinéma', aide: 'Toutes les animations' },
  { id: 'sobre', libelle: 'Sobre', aide: 'Animations réduites au strict utile' },
  { id: 'immobile', libelle: 'Immobile', aide: 'Aucune animation' },
]

/**
 * Réglages des thèmes, volontairement discrets : un point en bas à droite qui
 * ne se montre qu'au survol, et un petit panneau pour choisir le thème
 * et le niveau d'animation.
 */
export function Selecteur({ compte = false }: { compte?: boolean }) {
  const { theme, themes, id, choisir, prechauffer, animation, reglerAnimation, enChangement, erreur } =
    useTheme()
  const [ton] = useTon()
  const [ouvert, setOuvert] = useState(false)
  const racine = useRef<HTMLDivElement>(null)
  const titre = useId()

  useEffect(() => {
    if (!ouvert) return
    const fermerSiEchap = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      // La touche a servi : la page derrière ne doit pas s'en servir aussi pour partir.
      e.preventDefault()
      setOuvert(false)
    }
    const fermerSiDehors = (e: PointerEvent) => {
      if (racine.current && !racine.current.contains(e.target as Node)) setOuvert(false)
    }
    document.addEventListener('keydown', fermerSiEchap)
    document.addEventListener('pointerdown', fermerSiDehors)
    return () => {
      document.removeEventListener('keydown', fermerSiEchap)
      document.removeEventListener('pointerdown', fermerSiDehors)
    }
  }, [ouvert])

  return (
    <div className={styles.racine} data-ton={ton} data-reglages ref={racine}>
      {ouvert && (
        <section className={styles.panneau} data-panneau aria-labelledby={titre}>
          <h2 id={titre} className={styles.titre}>
            Thèmes
          </h2>
          <ul className={styles.liste}>
            {themes.map((t) => (
              <li key={t.id} className={styles.ligne}>
                <button
                  type="button"
                  className={styles.theme}
                  aria-pressed={t.id === id}
                  disabled={enChangement}
                  onClick={() => void choisir(t.id)}
                  onPointerEnter={() => prechauffer(t.id)}
                  onFocus={() => prechauffer(t.id)}
                >
                  <span className={styles.apercu} data-scene={t.id} aria-hidden="true">
                    {t.apercu.map((couleur, i) => (
                      <i key={i} style={{ background: couleur }} />
                    ))}
                  </span>
                  <span className={styles.nom}>{t.nom}</span>
                  <span className={styles.description}>{t.description}</span>
                </button>
              </li>
            ))}
          </ul>
          {erreur && (
            <p className={styles.erreur} role="alert">
              {erreur}
            </p>
          )}
          {/* Le large range cette suite dans une colonne ; ailleurs, la boîte et ses titres sont invisibles. */}
          <div className={styles.suite} data-suite>
            <h2 className={styles.enLarge} aria-hidden="true">
              Animations
            </h2>
            <div className={styles.animations} role="radiogroup" aria-label="Niveau d’animation">
              {NIVEAUX.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  role="radio"
                  aria-checked={animation === n.id}
                  title={n.aide}
                  onClick={() => reglerAnimation(n.id)}
                >
                  {n.libelle}
                </button>
              ))}
            </div>
            <p className={styles.enLarge} aria-hidden="true">
              {NIVEAUX.find((n) => n.id === animation)?.aide}.
            </p>
            {/* Le large : un poids au bout d'une corde fait voir le niveau choisi, à chaque choix. */}
            {id === 'large' && <i key={animation} data-essai aria-hidden="true" />}
            {compte && (
              <div className={styles.liens}>
                <Link to="/rappels">Rappels</Link>
                <Link to="/compte">Mon compte</Link>
              </div>
            )}
          </div>
          {theme?.Reglage && <theme.Reglage />}
        </section>
      )}
      <button
        type="button"
        className={styles.bouton}
        aria-label="Réglages du thème"
        aria-expanded={ouvert}
        onClick={() => setOuvert((o) => !o)}
      >
        <span aria-hidden="true" />
      </button>
    </div>
  )
}
