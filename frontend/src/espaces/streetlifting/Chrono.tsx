import { useEffect, useRef, useState } from 'react'

/**
 * Le chrono d'un maintien : un appui le lance, un autre l'arrête et note les secondes entières tenues. Il compte
 * sur l'horloge, pas sur ses propres battements : un écran qui ralentit ne lui fait pas perdre de temps.
 */
export function Chrono({
  nom,
  vise,
  className,
  partir,
  arreter,
  noter,
}: {
  nom: string
  /** Les secondes demandées par le programme : le chrono dit quand elles y sont. */
  vise?: number | null | undefined
  className?: string | undefined
  /** Le chrono vient de partir. */
  partir?: () => void
  /** Il s'arrête, avant que ses secondes soient notées. */
  arreter?: () => void
  noter: (secondes: number) => void
}) {
  const depart = useRef(0)
  const [ecoule, setEcoule] = useState<number | null>(null)
  const enRoute = ecoule !== null
  useEffect(() => {
    if (!enRoute) return
    const battement = setInterval(() => setEcoule(Math.floor((Date.now() - depart.current) / 1000)), 100)
    return () => clearInterval(battement)
  }, [enRoute])

  function appuyer() {
    if (!enRoute) {
      depart.current = Date.now()
      partir?.()
      return setEcoule(0)
    }
    const tenues = Math.floor((Date.now() - depart.current) / 1000)
    setEcoule(null)
    arreter?.()
    if (tenues > 0) noter(Math.min(600, tenues))
  }
  return (
    <button
      type="button"
      className={className}
      data-chrono={enRoute ? 'marche' : 'pret'}
      data-tenu={(enRoute && !!vise && ecoule >= vise) || undefined}
      aria-label={enRoute ? `Arrêter le chrono, ${nom}` : `Lancer le chrono, ${nom}`}
      onClick={appuyer}
    >
      {enRoute ? `${ecoule} s, arrêter` : 'Chrono'}
    </button>
  )
}
