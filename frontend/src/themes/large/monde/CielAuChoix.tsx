import { type KeyboardEvent, useEffect, useLayoutEffect, useRef, useState } from 'react'

import { type Ciel, CIELS } from '../../ambiances'
import { useTheme } from '../../contexte'
import styles from './CielAuChoix.module.css'
import beau from './ciels/beau.webp'
import brume from './ciels/brume.webp'
import coucher from './ciels/coucher.webp'
import nuit from './ciels/nuit.webp'
import tempete from './ciels/tempete.webp'
import { monde } from './monde'

/** De vraies prises de vue du décor ; « En direct » n'en a pas, ses couleurs sont celles du dehors. */
const VUES: Readonly<Record<Exclude<Ciel, 'direct'>, string>> = { beau, coucher, tempete, nuit, brume }

const DITS: Readonly<Record<Ciel, string>> = {
  direct: 'Le temps qu’il fait à Ouistreham.',
  beau: 'Un ciel dégagé, à l’heure qu’il est.',
  coucher: 'Les couleurs du soir, à toute heure.',
  tempete: 'Grosse houle, grains et éclairs. Elle change avec l’heure.',
  nuit: 'Les étoiles et la lune, à toute heure.',
  brume: 'Le petit matin, à toute heure.',
}

/** Le temps de traverser la rangée sans rien vouloir : en dessous, la souris ne fait que passer. */
const PASSAGE = 140
const PAS: Readonly<Record<string, number>> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }

/**
 * Le ciel du décor (panneau des réglages). La souris posée sur une vue, ou les flèches, la montrent aussitôt dans le
 * vrai paysage : le reste du panneau s'efface pour lui laisser la place.
 */
export function CielAuChoix() {
  const { ciel, reglerCiel, animation } = useTheme()
  const [vu, setVu] = useState<Ciel | null>(null)
  const attente = useRef(0)
  const racine = useRef<HTMLDivElement>(null)
  const boutons = useRef(new Map<Ciel, HTMLButtonElement>())

  useEffect(() => {
    monde.preparerLesCiels()
    return () => {
      clearTimeout(attente.current)
      monde.essayerCiel(null)
    }
  }, [])

  // Le panneau sait qu'il porte le choix du ciel, et s'il doit s'effacer : les styles en dépendent.
  useLayoutEffect(() => {
    const panneau = racine.current?.parentElement
    if (!panneau) return
    panneau.dataset.ciel = vu === null ? 'pose' : 'montre'
    return () => {
      delete panneau.dataset.ciel
    }
  }, [vu])

  const montrer = (c: Ciel | null) => {
    clearTimeout(attente.current)
    setVu(c)
    monde.essayerCiel(c)
  }
  const survoler = (c: Ciel) => {
    clearTimeout(attente.current)
    if (vu) montrer(c)
    else attente.current = window.setTimeout(() => montrer(c), PASSAGE)
  }
  const choisir = (c: Ciel) => {
    reglerCiel(c)
    montrer(c)
  }
  const fleches = (e: KeyboardEvent) => {
    const i = CIELS.findIndex((c) => c.id === ciel)
    const n = CIELS.length
    const vers =
      e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : e.key in PAS ? (i + PAS[e.key]! + n) % n : -1
    if (vers < 0) return
    // La page derrière voyage avec les flèches : celles-ci sont pour les réglages.
    e.preventDefault()
    e.stopPropagation()
    const { id } = CIELS[vers]!
    choisir(id)
    boutons.current.get(id)?.focus()
  }

  const montre = vu ?? ciel
  return (
    <div
      ref={racine}
      className={styles.ciel}
      data-ciel-au-choix
      data-montre={vu !== null || undefined}
      onPointerLeave={() => montrer(null)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) montrer(null)
      }}
    >
      <h2 id="ciel-au-choix">Ciel</h2>
      <p className={styles.dit} role="status">
        {montre === 'tempete' && animation !== 'cinema'
          ? animation === 'sobre'
            ? 'Grosse houle et grains, sans éclairs : tes animations sont en Sobre.'
            : 'La houle et la foudre, arrêtées sur un instant.'
          : DITS[montre]}{' '}
        {montre !== 'direct' && (
          <>
            Seul le décor change : tes chiffres, la marée, l’heure et le drapeau de baignade restent vrais.{' '}
            {ciel !== 'direct' && <b>« En direct » rend le vrai ciel.</b>}
          </>
        )}
      </p>
      <div className={styles.vues} role="radiogroup" aria-labelledby="ciel-au-choix" onKeyDown={fleches}>
        {CIELS.map(({ id, nom }) => (
          <button
            key={id}
            ref={(el) => {
              if (el) boutons.current.set(id, el)
            }}
            type="button"
            role="radio"
            aria-checked={ciel === id}
            tabIndex={ciel === id ? 0 : -1}
            onPointerEnter={(e) => {
              if (e.pointerType === 'mouse') survoler(id)
            }}
            onClick={() => choisir(id)}
          >
            {id === 'direct' ? (
              <i style={{ background: monde.degradeDuDehors() }} />
            ) : (
              <img src={VUES[id]} alt="" width={320} height={170} />
            )}
            <span>{nom}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
