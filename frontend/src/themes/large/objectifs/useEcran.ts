import { useEffect, useMemo, useState } from 'react'

import { type Ecran, ecran } from './geometrie'

/** La taille de la fenêtre : la corde et la drisse se posent dessus, au pixel de la lampe. */
export function useEcran(): Ecran {
  const [taille, setTaille] = useState(() => [window.innerWidth, window.innerHeight] as const)
  useEffect(() => {
    const suivre = () => setTaille([window.innerWidth, window.innerHeight])
    window.addEventListener('resize', suivre)
    return () => window.removeEventListener('resize', suivre)
  }, [])
  return useMemo(() => ecran(...taille), [taille])
}
