import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'

import type { Briefing } from '../../api/types'
import { VueBriefing } from './Briefings'

it('distingue la séance à rattraper des autres lignes', () => {
  const briefing = {
    type: 'jour',
    titre: 'Briefing du jour',
    sous_titre: 'Dimanche 27 décembre',
    sections: [
      {
        espace: 'streetlifting',
        titre: 'Séance du jour',
        valeur: 'Dips 4×8',
        lignes: ['Séance 1 sur 2', 'À rattraper : Traction 3×5, prévue le 26/12'],
      },
    ],
  } as Briefing
  render(<VueBriefing briefing={briefing} />)
  expect(screen.getByText(/^À rattraper/)).toHaveAttribute('data-attend')
  expect(screen.getByText('Séance 1 sur 2')).not.toHaveAttribute('data-attend')
})
