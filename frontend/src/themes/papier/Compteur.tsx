import { animate } from 'motion/react'
import { useEffect, useRef, useState } from 'react'

import { nombre } from '../../commun/format'

/**
 * Un nombre qui compte depuis sa valeur précédente quand il change. Il part de la vraie valeur, jamais de
 * zéro : une charge à l'écran doit être juste à tout instant, même si l'animation est figée (onglet masqué).
 */
export function Compteur({ valeur, decimales = 0 }: { valeur: number; decimales?: number }) {
  const [affiche, setAffiche] = useState(valeur)
  const depart = useRef(valeur)

  useEffect(() => {
    const lecture = animate(depart.current, valeur, {
      duration: 0.9,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => {
        depart.current = v
        setAffiche(v)
      },
    })
    return () => lecture.stop()
  }, [valeur])

  return <>{nombre(Number(affiche.toFixed(decimales)))}</>
}
