import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'

import { Depliant } from './Depliant'

it('annonce ce qu’il cache et sa valeur, puis le montre', () => {
  render(
    <Depliant titre="Le calcul" apercu="+39 kg">
      <p>3 séries de 5</p>
    </Depliant>,
  )
  const boite = screen.getByRole('group')
  expect(boite).not.toHaveAttribute('open')
  expect(screen.getByText('+39 kg')).toBeVisible()
  fireEvent.click(screen.getByText('Le calcul'))
  expect(boite).toHaveAttribute('open')
  expect(screen.getByText('3 séries de 5')).toBeVisible()
})

it('peut s’ouvrir d’emblée', () => {
  render(
    <Depliant titre="À vérifier" ouvert>
      <p>Deux points</p>
    </Depliant>,
  )
  expect(screen.getByText('Deux points')).toBeVisible()
})
