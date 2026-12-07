import { screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { rendre } from '../../test/rendu'
import { useAnalyse } from './useAnalyse'

const exercice = (id: number, slug: string, nom: string, categorie: string) => ({
  id,
  slug,
  nom,
  categorie,
  charge_externe: categorie !== 'principal',
})

const EXERCICES = [
  exercice(1, 'curl', 'Curl', 'renfo'),
  exercice(2, 'traction', 'Tractions', 'principal'),
  exercice(3, 'squat', 'Squat', 'renfo'),
  exercice(4, 'developpe-couche', 'Développé couché', 'principal'),
]

function Sonde() {
  const { exercices, exerciceId } = useAnalyse()
  return (
    <p data-testid="etat">
      {exercices.etat === 'pret' ? `${exercices.valeur.map((e) => e.nom).join('|')} #${exerciceId}` : '…'}
    </p>
  )
}

describe('useAnalyse', () => {
  beforeEach(() => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (requete) => {
      const url = requete instanceof Request ? requete.url : String(requete)
      return Response.json(url.includes('/exercices') ? EXERCICES : [])
    })
  })

  it('ne propose que les exercices principaux, et part du premier d’entre eux', async () => {
    rendre(<Sonde />)

    await waitFor(() => expect(screen.getByTestId('etat')).toHaveTextContent('Tractions|Développé couché #2'))
  })
})
