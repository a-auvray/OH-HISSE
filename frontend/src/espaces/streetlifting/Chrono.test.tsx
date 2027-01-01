import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { Chrono } from './Chrono'

describe('Chrono d’un maintien', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())
  const appuyer = () => fireEvent.click(screen.getByRole('button'))

  it('compte, dit quand la durée prévue est tenue, et note les secondes entières', () => {
    const noter = vi.fn()
    render(<Chrono nom="série 1" vise={17} noter={noter} />)
    appuyer()
    act(() => void vi.advanceTimersByTime(16_900))
    expect(screen.getByRole('button')).toHaveTextContent('16 s, arrêter')
    expect(screen.getByRole('button')).not.toHaveAttribute('data-tenu')
    act(() => void vi.advanceTimersByTime(1_200))
    expect(screen.getByRole('button')).toHaveAttribute('data-tenu')
    appuyer()
    expect(noter).toHaveBeenCalledExactlyOnceWith(18)
    expect(screen.getByRole('button')).toHaveTextContent('Chrono')
  })

  it('un appui pour rien ne note rien, et rend le chrono libre', () => {
    const noter = vi.fn()
    const arreter = vi.fn()
    render(<Chrono nom="série 1" arreter={arreter} noter={noter} />)
    appuyer()
    appuyer()
    expect(noter).not.toHaveBeenCalled()
    expect(arreter).toHaveBeenCalledOnce()
  })
})
