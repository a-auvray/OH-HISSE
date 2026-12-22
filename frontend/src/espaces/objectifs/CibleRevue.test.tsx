import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import type { ObjectifLu } from '../../api/types'
import { rendre } from '../../test/rendu'
import { CibleRevueCourte } from './CibleRevue'
import { DepartObjectif } from './DepartObjectif'

const REVISION = {
  cible_kg: 40,
  niveau_kg: 39.1,
  sens: 'baisse',
  raison: '2 séances plus dures que prévu : ton niveau actuel est estimé à +39,1 kg, et il reste 11 jours',
}
const objectif = (modif: object = {}) =>
  ({
    id: 3,
    valeur_cible_kg: 45,
    charge_externe: false,
    progression: null,
    depart_kg: 40,
    revision: REVISION,
    ...modif,
  }) as ObjectifLu

describe('Cible revue', () => {
  it('se montre à côté du départ, avec sa raison et la cible gardée', () => {
    render(<DepartObjectif objectif={objectif()} />)

    const [revue] = screen.getAllByRole('definition')
    expect(screen.getByText('Cible revue à la baisse')).toBeInTheDocument()
    expect(revue).toHaveTextContent('+40 kg')
    expect(revue).toHaveTextContent('2 séances plus dures que prévu')
    expect(revue).toHaveTextContent('Ta cible de +45 kg est gardée.')
  })

  it('ne dit rien quand la cible tient', () => {
    rendre(<CibleRevueCourte objectif={objectif({ revision: null })} />)
    expect(screen.queryByText(/Cible revue/)).not.toBeInTheDocument()
  })

  it('tient en une ligne pour les autres objectifs', () => {
    rendre(<CibleRevueCourte objectif={objectif()} />)
    expect(screen.getByText(/Cible revue à \+40 kg\. 2 séances plus dures/)).toBeInTheDocument()
  })
})
