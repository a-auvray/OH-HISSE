import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { Ciel } from '../../ambiances'
import { ContexteTheme, type ContexteThemeValeur } from '../../contexte'
import { CielAuChoix } from './CielAuChoix'
import { monde } from './monde'

function Reglages({ depart = 'direct' }: { depart?: Ciel }) {
  const [ciel, reglerCiel] = useState<Ciel>(depart)
  return (
    <ContexteTheme value={{ animation: 'cinema', ciel, reglerCiel } as unknown as ContexteThemeValeur}>
      <CielAuChoix />
    </ContexteTheme>
  )
}
const ciel = (nom: string) => screen.getByRole('radio', { name: nom })

describe('le choix du ciel', () => {
  let essayer: ReturnType<typeof vi.spyOn>
  beforeEach(() => {
    vi.useFakeTimers()
    essayer = vi.spyOn(monde, 'essayerCiel').mockImplementation(() => {})
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('dit que les données restent vraies, et comment revenir au vrai ciel', () => {
    render(<Reglages />)
    expect(screen.getByRole('status')).toHaveTextContent('Ouistreham')
    expect(screen.queryByText(/restent vrais/)).toBeNull()
    fireEvent.click(ciel('Tempête'))
    expect(ciel('Tempête')).toBeChecked()
    expect(screen.getByRole('status')).toHaveTextContent('le drapeau de baignade restent vrais')
    expect(screen.getByRole('status')).toHaveTextContent('« En direct » rend le vrai ciel')
  })

  it('montre un ciel sous la souris sans le choisir, et le rend en partant', () => {
    render(<Reglages />)
    const souris = { pointerType: 'mouse' }
    // La souris qui ne fait que passer ne change rien.
    fireEvent.pointerEnter(ciel('Tempête'), souris)
    vi.advanceTimersByTime(60)
    expect(essayer).not.toHaveBeenCalled()
    fireEvent.pointerEnter(ciel('Tempête'), souris)
    vi.advanceTimersByTime(200)
    expect(essayer).toHaveBeenLastCalledWith('tempete')
    expect(ciel('En direct')).toBeChecked()
    fireEvent.pointerLeave(ciel('Tempête').closest('[data-ciel-au-choix]')!, souris)
    expect(essayer).toHaveBeenLastCalledWith(null)
  })

  it('se choisit aux flèches, qui ne font pas voyager la page', () => {
    const page = vi.fn()
    document.addEventListener('keydown', page)
    render(<Reglages />)
    fireEvent.keyDown(ciel('En direct'), { key: 'ArrowRight' })
    expect(ciel('Grand beau')).toBeChecked()
    expect(ciel('Grand beau')).toHaveFocus()
    fireEvent.keyDown(ciel('Grand beau'), { key: 'Home' })
    fireEvent.keyDown(ciel('En direct'), { key: 'ArrowLeft' })
    expect(ciel('Brume du matin')).toBeChecked()
    expect(essayer).toHaveBeenLastCalledWith('brume')
    expect(page).not.toHaveBeenCalled()
    document.removeEventListener('keydown', page)
  })
})
