import { act, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ContexteTheme, type ContexteThemeValeur } from '../../themes/contexte'
import { cranSuivant } from './crans'
import { PasAPas } from './PasAPas'

describe('Un cran de plus ou de moins', () => {
  it('avance d’une répétition, de 2,5 kg ou d’un demi-point d’effort', () => {
    expect(cranSuivant('reps', '5', 1, null)).toBe('6')
    expect(cranSuivant('lest', '22,5', 1, null)).toBe('25')
    expect(cranSuivant('rpe', '7.5', -1, null)).toBe('7')
  })

  it('part de ce qui était prévu quand le champ est vide', () => {
    expect(cranSuivant('reps', '', 1, 8)).toBe('8')
    expect(cranSuivant('lest', '', -1, 20)).toBe('20')
    expect(cranSuivant('rpe', '', 1, undefined)).toBe('8')
  })

  it('s’arrête au bout', () => {
    expect(cranSuivant('reps', '0', -1, null)).toBeNull()
    expect(cranSuivant('lest', '1.25', -1, null)).toBe('0')
    expect(cranSuivant('rpe', '10', 1, null)).toBeNull()
    expect(cranSuivant('rpe', '6', -1, null)).toBeNull()
  })
})

function Essai() {
  const [v, setV] = useState('5')
  return (
    <PasAPas nom="Répétitions, série 1" cran={(s) => cranSuivant('reps', v, s, null)} changer={setV}>
      <input aria-label="Répétitions, série 1" value={v} onChange={(e) => setV(e.target.value)} />
    </PasAPas>
  )
}

function plusDuLarge() {
  render(
    <ContexteTheme value={{ id: 'large' } as ContexteThemeValeur}>
      <Essai />
    </ContexteTheme>,
  )
  return screen.getByRole('button', { name: 'Répétitions, série 1 : plus' })
}

describe('Les boutons moins et plus', () => {
  afterEach(() => vi.useRealTimers())

  it('n’existent que dans Le large', () => {
    render(<Essai />)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('changent le champ une seule fois par appui, à la souris comme au lecteur d’écran', () => {
    const plus = plusDuLarge()
    fireEvent.pointerDown(plus, { button: 0, pointerType: 'mouse' })
    expect(screen.getByRole('textbox')).toHaveValue('6')
    fireEvent.pointerUp(plus)
    fireEvent.click(plus, { detail: 1 })
    expect(screen.getByRole('textbox')).toHaveValue('6')
    fireEvent.click(plus, { detail: 0 })
    expect(screen.getByRole('textbox')).toHaveValue('7')
  })

  it('au doigt, ne changent rien si le geste fait défiler la page, et un seul cran si l’on touche', () => {
    const plus = plusDuLarge()
    fireEvent.pointerDown(plus, { button: 0, pointerType: 'touch' })
    fireEvent.pointerCancel(plus)
    expect(screen.getByRole('textbox')).toHaveValue('5')

    fireEvent.pointerDown(plus, { button: 0, pointerType: 'touch' })
    fireEvent.pointerUp(plus)
    fireEvent.click(plus, { detail: 1 })
    expect(screen.getByRole('textbox')).toHaveValue('6')
  })

  it('au doigt, défilent quand on garde appuyé, sans cran de plus en relâchant', () => {
    vi.useFakeTimers()
    const plus = plusDuLarge()
    fireEvent.pointerDown(plus, { button: 0, pointerType: 'touch' })
    act(() => void vi.advanceTimersByTime(430))
    act(() => void vi.advanceTimersByTime(85))
    expect(screen.getByRole('textbox')).toHaveValue('7')
    fireEvent.pointerUp(plus)
    fireEvent.click(plus, { detail: 1 })
    expect(screen.getByRole('textbox')).toHaveValue('7')
  })
})
