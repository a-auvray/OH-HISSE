import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import type { EtatDuJour } from '../../api/types'
import { MusclesFatigues } from './MusclesFatigues'

const muscle = (code: string, restant_h: number, gros = true) => ({ code, nom: code, gros, restant_h })
const recuperation = (restant_h: number, muscles?: ReturnType<typeof muscle>[]) =>
  ({ restant_h, recupere: restant_h <= 0, muscles }) as EtatDuJour['recuperation']

describe('récupération muscle par muscle', () => {
  it('met en gras le gros muscle qui fixe le délai, même derrière un petit plus long', () => {
    render(
      <MusclesFatigues
        recuperation={recuperation(51, [
          muscle('triceps', 60, false),
          muscle('dorsaux', 51),
          muscle('tronc', 0),
        ])}
      />,
    )

    const [premier, second] = screen.getAllByRole('listitem')
    expect(premier).toHaveTextContent('triceps60 h')
    expect(premier).not.toHaveAttribute('data-decisif')
    expect(second).toHaveAttribute('data-decisif')
    expect(screen.getByText(/En gras, le muscle qui fixe le délai\./)).toBeInTheDocument()
    expect(screen.getByText('1 muscle prêt')).toBeInTheDocument()
  })

  it('ne désigne personne quand le délai ne vient pas d’un muscle', () => {
    render(<MusclesFatigues recuperation={recuperation(96, [muscle('dorsaux', 20)])} />)

    expect(screen.getByRole('listitem')).not.toHaveAttribute('data-decisif')
    expect(screen.queryByText(/En gras/)).not.toBeInTheDocument()
  })

  it('montre trois muscles au plus, celui qui décide compris, et le reste à la demande', () => {
    const petits = [70, 69, 68, 67, 66, 65].map((h, i) => muscle(`petit ${i}`, h, false))
    render(<MusclesFatigues recuperation={recuperation(40, [...petits, muscle('dorsaux', 40)])} />)

    expect(screen.getAllByRole('listitem')).toHaveLength(3)
    expect(screen.getByText('dorsaux')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '4 autres en cours' }))
    expect(screen.getAllByRole('listitem')).toHaveLength(7)
    fireEvent.click(screen.getByRole('button', { name: 'Garder les trois premiers' }))
    expect(screen.getAllByRole('listitem')).toHaveLength(3)
  })

  it('le dit quand tout est prêt, et se tait sans détail', () => {
    const { container, rerender } = render(
      <MusclesFatigues recuperation={recuperation(0, [muscle('dorsaux', 0)])} />,
    )
    expect(screen.getByText('Tous tes muscles sont prêts.')).toBeInTheDocument()

    rerender(<MusclesFatigues recuperation={recuperation(0)} />)
    expect(container).toBeEmptyDOMElement()
  })
})
