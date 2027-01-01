import { useState } from 'react'

/**
 * « Supprimer », pour ce qui ne se retrouve pas : un premier appui pose la question, sur place ; le second efface.
 * `supprimer` rend un message d'erreur à afficher, ou null.
 */
export function SupprimerSur({
  quoi,
  className,
  supprimer,
}: {
  /** Ce qui va disparaître : « Cet objectif ». */
  quoi: string
  className?: string | undefined
  supprimer: () => Promise<string | null>
}) {
  const [demande, setDemande] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  if (!demande)
    return (
      <button type="button" className={className} onClick={() => setDemande(true)}>
        Supprimer
      </button>
    )
  return (
    <>
      <span role="alert">{erreur ?? `${quoi} disparaît pour de bon.`}</span>
      <button type="button" className={className} onClick={() => void supprimer().then(setErreur)}>
        Oui, supprimer
      </button>
      <button
        type="button"
        className={className}
        // Le choix sans risque est sous la main.
        ref={(el) => el?.focus({ preventScroll: true })}
        onClick={() => {
          setDemande(false)
          setErreur(null)
        }}
      >
        Garder
      </button>
    </>
  )
}
