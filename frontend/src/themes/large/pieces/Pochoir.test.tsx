import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { Pochoir } from './Pochoir'

describe('Pochoir', () => {
  it('reste un vrai texte, tracé ou peint', () => {
    const { rerender, container } = render(<Pochoir texte="Force" peint={false} />)
    expect(screen.getByText('Force')).toBeInTheDocument()
    expect(container.firstChild).not.toHaveAttribute('data-peint')
    rerender(<Pochoir texte="Force" />)
    expect(container.firstChild).toHaveAttribute('data-peint')
    for (const c of container.querySelectorAll('canvas')) expect(c).toHaveAttribute('aria-hidden', 'true')
  })

  it('se tait quand un champ dit déjà le nombre', () => {
    render(<Pochoir texte="+20" muet />)
    expect(screen.getByText('+20')).toHaveAttribute('aria-hidden', 'true')
  })
})
