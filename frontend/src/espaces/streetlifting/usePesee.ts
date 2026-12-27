import { type FormEvent, useState } from 'react'

import { api } from '../../api/client'
import { messageErreur } from '../../api/types'
import { aujourdhui } from '../../commun/format'

/** Le poids du jour, tapé en passant : l'enregistrer, et dire pourquoi si le serveur refuse. */
export function usePesee(apresPesee: () => void) {
  const [poids, setPoids] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const [enCours, setEnCours] = useState(false)

  async function enregistrer(evenement?: FormEvent) {
    evenement?.preventDefault()
    setEnCours(true)
    const { error } = await api.POST('/api/vie-courante/pesees', {
      body: { date: aujourdhui(), poids_kg: Number(poids.replace(',', '.')) },
    })
    setEnCours(false)
    if (error) {
      setErreur(messageErreur(error, 'Pesée impossible.'))
      return
    }
    apresPesee()
  }
  return { poids, setPoids, erreur, enCours, enregistrer }
}
