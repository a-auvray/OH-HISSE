import { type FormEvent, type KeyboardEvent, useState } from 'react'

import { duree, nombre } from '../../../commun/format'
import styles from './SaisieNuit.module.css'

/** Un quart d'heure : on ne sait pas mieux combien on a dormi. */
const PAS = 0.25
/** Le champ vide propose une nuit ordinaire, d'où partent les boutons. */
const ORDINAIRE = 7.5
const MAX_H = 16

/** Les cinq qualités, d'un mince croissant à la pleine lune (part éclairée du disque). */
const PHASES = [0.16, 0.36, 0.56, 0.78, 1] as const

const lire = (texte: string): number | null => {
  const v = Number(texte.trim().replace(',', '.'))
  return texte.trim() === '' || Number.isNaN(v) ? null : v
}

/**
 * La nuit en deux gestes : les heures, au clavier, aux flèches ou au bouton (un quart d'heure à la fois), et
 * la qualité, d'un mince croissant à la pleine lune.
 */
export function SaisieNuit({
  derniere,
  qualiteNotee = null,
  noter,
}: {
  derniere: number | null
  qualiteNotee?: number | null
  /** Enregistre ; rend un message d'erreur, ou null. */
  noter: (heures: string, qualite: number | null) => Promise<string | null>
}) {
  const [heures, setHeures] = useState<string | null>(null)
  /** Absent tant qu'on n'y a pas touché : la qualité déjà notée reste. */
  const [choisie, setQualite] = useState<number | null>()
  const qualite = choisie === undefined ? qualiteNotee : choisie
  const [erreur, setErreur] = useState<string | null>(null)
  const texte = heures ?? (derniere === null ? '' : nombre(derniere))
  const valeur = lire(texte)

  function pousser(sens: 1 | -1) {
    const depart = valeur ?? ORDINAIRE
    // La première poussée propose la nuit ordinaire ; les suivantes tombent sur un quart d'heure rond.
    const suite = valeur === null ? depart : (Math.round(depart / PAS) + sens) * PAS
    setHeures(nombre(Math.min(MAX_H, Math.max(0, suite))))
  }

  function auClavier(e: KeyboardEvent) {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
    e.preventDefault()
    pousser(e.key === 'ArrowUp' ? 1 : -1)
  }

  async function enregistrer(evenement: FormEvent) {
    evenement.preventDefault()
    const message = await noter(texte, qualite)
    setErreur(message)
    if (!message) setHeures(null)
  }

  return (
    <form className={styles.saisie} onSubmit={enregistrer}>
      <div className={styles.heures}>
        <button type="button" aria-label="Un quart d’heure de moins" onClick={() => pousser(-1)}>
          <span aria-hidden="true">−</span>
        </button>
        <label>
          <span className="sr-only">Heures dormies</span>
          <input
            inputMode="decimal"
            autoComplete="off"
            placeholder="7,5"
            value={texte}
            onChange={(e) => setHeures(e.target.value)}
            onKeyDown={auClavier}
            required
          />
          <span>h</span>
        </label>
        <button type="button" aria-label="Un quart d’heure de plus" onClick={() => pousser(1)}>
          <span aria-hidden="true">+</span>
        </button>
        <span className={styles.soit} aria-hidden="true">
          {valeur !== null && valeur >= 0 && valeur % 1 !== 0 && `soit ${duree(valeur)}`}
        </span>
      </div>
      <div className={styles.qualite}>
        <div className={styles.lunes} role="radiogroup" aria-label="Qualité du sommeil">
          {PHASES.map((phase, i) => {
            const n = i + 1
            return (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={qualite === n}
                aria-label={`Qualité ${n} sur 5`}
                data-allume={qualite !== null && n <= qualite ? true : undefined}
                style={{ ['--rang' as string]: i }}
                onClick={() => setQualite(qualite === n ? null : n)}
              >
                <Lune phase={phase} />
              </button>
            )
          })}
        </div>
        <button type="submit" className={styles.noter}>
          Noter
        </button>
        {erreur && (
          <p className={styles.erreur} role="alert">
            {erreur}
          </p>
        )}
      </div>
    </form>
  )
}

/** Une lune croissante : la moitié éclairée, et un terminateur en demi-ellipse. */
function Lune({ phase }: { phase: number }) {
  const r = 9
  const k = Math.abs(1 - 2 * phase) * r
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r={r} />
      <path
        d={`M12 ${12 - r}A${r} ${r} 0 0 1 12 ${12 + r}A${k} ${r} 0 0 ${phase > 0.5 ? 1 : 0} 12 ${12 - r}Z`}
      />
    </svg>
  )
}
