import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'

import { Filin } from './Filin'
import { Fonte } from './Fonte'
import { Plaque } from './Plaque'

it('la plaque porte le signe et la couleur de son type, et dit si la séance est faite', () => {
  const { container, rerender } = render(<Plaque type="test">Test</Plaque>)
  const plaque = container.firstElementChild as HTMLElement
  expect(plaque).toHaveTextContent('Test')
  expect(plaque.querySelector('svg')).toBeInTheDocument()
  expect(plaque.style.getPropertyValue('--type')).toBe('var(--pavillon-test)')
  expect(plaque).not.toHaveAttribute('data-faite')

  rerender(<Plaque type="test" faite />)
  expect(plaque).toHaveAttribute('data-faite')
  // Sans mot, elle devient carrée.
  expect(plaque).toHaveAttribute('data-nue')
})

it('une plaque de couleur n’emprunte le signe d’aucun type', () => {
  const { container } = render(
    <Plaque type={null} couleur="red">
      Décharge
    </Plaque>,
  )
  expect(container.querySelector('svg')).not.toBeInTheDocument()
})

it('la corde s’arrête à la part faite et serre un nœud par point gagné', () => {
  const { container, rerender } = render(<Filin part={0.5} noeuds={4} />)
  const filin = container.firstElementChild as HTMLElement
  const passes = () => container.querySelectorAll('[data-passe]').length
  expect(filin.style.getPropertyValue('--part')).toBe('0.5')
  expect(passes()).toBe(2)
  rerender(<Filin part={1.4} noeuds={4} />)
  expect(filin.style.getPropertyValue('--part')).toBe('1')
  expect(passes()).toBe(4)
  rerender(<Filin part={-0.25} noeuds={4} />)
  expect(filin).toHaveAttribute('data-vide')
  expect(passes()).toBe(0)
})

it('la fonte se nomme par sa charge', () => {
  render(<Fonte chiffre="47,5" unite="kg" />)
  expect(screen.getByRole('img', { name: 'À hisser : 47,5 kg' })).toBeInTheDocument()
})
