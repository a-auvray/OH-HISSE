import { useEffect, useRef, useState } from 'react'

import { dateLongue } from '../../commun/format'
import { type DuCalendrier, type Issue, nomDe } from './changements'

const TRACES = {
  Modifier: 'M3.5 16.5l.9-3.9L13.6 3.4l3 3-9.2 9.2zM11.6 5.4l3 3',
  Déplacer: 'M2.5 10h15M13 5.5l4.5 4.5-4.5 4.5M7 5.5L2.5 10 7 14.5',
  Supprimer: 'M3.5 5.5h13M7.5 5.5V3h5v2.5M5.3 5.5l.8 11.5h7.8l.8-11.5M8.4 8.6v5.4M11.6 8.6v5.4',
} as const

function Geste({ nom, faire }: { nom: keyof typeof TRACES; faire: () => void }) {
  return (
    <button type="button" title={nom} data-geste={nom} onClick={faire}>
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <path d={TRACES[nom]} />
      </svg>
      <span>{nom}</span>
    </button>
  )
}

/** Les trois gestes d'une séance, posés contre elle : jamais sur elle, et rien autour ne bouge. */
export function GestesSeance({
  seance,
  className,
  modifier,
  deplacer,
  supprimer,
}: {
  seance: DuCalendrier
  className?: string | undefined
  modifier: () => void
  deplacer: () => void
  supprimer: () => void
}) {
  return (
    <div className={className} role="group" aria-label={`Pour ${nomDe(seance)}`}>
      <Geste nom="Modifier" faire={modifier} />
      <Geste nom="Déplacer" faire={deplacer} />
      <Geste nom="Supprimer" faire={supprimer} />
    </div>
  )
}

/** La question, là où l'on est : la séance est nommée, et la réponse est sous les doigts. */
export function ConfirmerSuppression({
  seance,
  className,
  boutons,
  supprimer,
  garder,
}: {
  seance: DuCalendrier
  className?: string | undefined
  /** Les classes des deux réponses. */
  boutons?: { oui?: string | undefined; non?: string | undefined }
  supprimer: () => Promise<Issue>
  garder: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const [enCours, setEnCours] = useState(false)
  const dehors = useRef(garder)
  useEffect(() => {
    dehors.current = garder
  })
  useEffect(() => {
    ref.current?.querySelector('button')?.focus({ preventScroll: true })
    const ailleurs = (e: globalThis.PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) dehors.current()
    }
    document.addEventListener('pointerdown', ailleurs)
    return () => document.removeEventListener('pointerdown', ailleurs)
  }, [])

  /** Le focus revient d'où la question est venue. */
  const renoncer = () => {
    const autour = ref.current?.parentElement
    garder()
    window.setTimeout(() =>
      autour?.querySelector<HTMLElement>('[data-seance], [data-supprimer]')?.focus({ preventScroll: true }),
    )
  }
  const question = `Supprimer « ${nomDe(seance)} » du ${dateLongue(seance.date)} ?`
  return (
    <div
      ref={ref}
      className={className}
      role="alertdialog"
      aria-label={question}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return
        e.preventDefault()
        e.stopPropagation()
        renoncer()
      }}
    >
      <p>{question}</p>
      {erreur && <p role="alert">{erreur}</p>}
      <div>
        <button
          type="button"
          className={boutons?.oui}
          data-oui
          disabled={enCours}
          onClick={() => {
            setEnCours(true)
            void supprimer().then((issue) => {
              if (issue.fait) return
              setEnCours(false)
              setErreur(issue.erreur ?? 'Rien n’a changé.')
            })
          }}
        >
          Supprimer
        </button>
        <button type="button" className={boutons?.non} onClick={renoncer}>
          Garder
        </button>
      </div>
    </div>
  )
}
