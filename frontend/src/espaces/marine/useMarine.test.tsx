import { fireEvent, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { rendre } from '../../test/rendu'
import { useMarine } from './useMarine'

function Sonde() {
  const { conditions, recharger } = useMarine()
  return (
    <button type="button" onClick={recharger}>
      {conditions.etat === 'erreur' ? conditions.message : conditions.etat}
      {conditions.etat === 'pret' && conditions.valeur?.spot.nom}
    </button>
  )
}

describe('useMarine', () => {
  it('dit la panne des plages au lieu d’une page vide, et « Réessayer » les relit', async () => {
    let enPanne = true
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (requete) => {
      const url = requete instanceof Request ? requete.url : String(requete)
      if (!url.includes('/spots')) return Response.json({ spot: { id: 1, nom: 'Ouistreham' } })
      return enPanne
        ? Response.json({ detail: 'Plages illisibles.' }, { status: 500 })
        : Response.json([{ id: 1, nom: 'Ouistreham' }])
    })
    rendre(<Sonde />)

    const bouton = await screen.findByRole('button', { name: 'Plages illisibles.' })
    enPanne = false
    fireEvent.click(bouton)
    expect(await screen.findByRole('button', { name: 'pretOuistreham' })).toBeInTheDocument()
  })
})
