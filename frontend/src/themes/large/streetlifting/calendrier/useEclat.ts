import { useEffect, useState } from 'react'

import { COUCHER, heureDeReference, LEVER, lumiere } from '../../monde/lumiere'
import { monde } from '../../monde/monde'

/** Ce que la lampe éclaire de plus que le jour : 1 la nuit, bien moins en plein midi. */
export function eclatA(instant: number, soleil: { lever: string; coucher: string }[] = []): number {
  const heures = (d: Date) => d.getHours() + d.getMinutes() / 60
  const date = new Date(instant)
  const jour = soleil.find((s) => new Date(s.lever).toDateString() === date.toDateString())
  const h = heureDeReference(
    heures(date),
    jour ? heures(new Date(jour.lever)) : LEVER,
    jour ? heures(new Date(jour.coucher)) : COUCHER,
  )
  return Math.round((0.42 + 0.58 * lumiere(h).lampes) * 100) / 100
}

/** L'éclat du fanal à l'heure que montre le monde ; il se règle seul au fil de la journée. */
export function useEclat(): number {
  const lire = () => eclatA(monde.instant, monde.conditions?.soleil)
  const [eclat, setEclat] = useState(lire)
  useEffect(() => {
    const suivre = () => setEclat(lire())
    suivre()
    const minuterie = window.setInterval(suivre, 60_000)
    const cesser = monde.abonner(suivre)
    return () => {
      window.clearInterval(minuterie)
      cesser()
    }
  }, [])
  return eclat
}
