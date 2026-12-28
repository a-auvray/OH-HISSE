import { fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AnimatePresence, usePresence } from 'motion/react'
import { type ReactNode, useState } from 'react'
import { useLocation } from 'react-router'
import { describe, expect, it } from 'vitest'

import { rendre } from '../../test/rendu'
import { ContexteTheme, type ContexteThemeValeur } from '../contexte'
import { Selecteur } from '../Selecteur'
import { Coque } from './Coque'

const theme = {
  id: 'large',
  animation: 'immobile',
  ciel: 'direct',
  themes: [],
  favoris: [],
} as unknown as ContexteThemeValeur

function Ou() {
  return <p data-testid="ou">{useLocation().pathname}</p>
}
/** Une page qui s'en va reste montée tant que son voyage n'est pas fini : ici, il ne finit pas. */
function EnVoyage({ children }: { children: ReactNode }) {
  usePresence()
  return children
}

/** La coque de Streetlifting, dont la flèche droite ramène à l'accueil. */
function afficher(contenu: ReactNode = null) {
  function Page() {
    const [la, setLa] = useState(true)
    return (
      <>
        <button type="button" onClick={() => setLa(false)}>
          partir
        </button>
        <AnimatePresence>
          {la && (
            <EnVoyage key="page">
              <Coque espace="streetlifting" titre="Streetlifting" onglets={[]}>
                {contenu}
              </Coque>
            </EnVoyage>
          )}
        </AnimatePresence>
      </>
    )
  }
  rendre(
    <ContexteTheme value={theme}>
      <Page />
      <Selecteur />
      <Ou />
    </ContexteTheme>,
    { adresse: '/streetlifting/saisie' },
  )
}
const ou = () => screen.getByTestId('ou').textContent
const SAISIE = '/streetlifting/saisie'

describe('Coque du Large, au clavier', () => {
  it.each(['Escape', 'ArrowRight'])('%s ramène à l’accueil', (key) => {
    afficher()
    fireEvent.keyDown(document.body, { key })
    expect(ou()).toBe('/')
  })

  it.each(['Escape', 'ArrowRight'])('%s ne quitte pas une séance commencée', (key) => {
    afficher(
      <form data-saisie>
        <button type="button">plus</button>
      </form>,
    )
    fireEvent.keyDown(screen.getByRole('button', { name: 'plus' }), { key })
    expect(ou()).toBe(SAISIE)
  })

  it('ne part pas sur une flèche tenue depuis la page d’avant', () => {
    afficher()
    fireEvent.keyDown(document.body, { key: 'ArrowRight', repeat: true })
    expect(ou()).toBe(SAISIE)
  })

  it('ne répond plus une fois la page en train de partir', () => {
    afficher()
    fireEvent.click(screen.getByRole('button', { name: 'partir' }))
    expect(screen.getByRole('main')).toBeInTheDocument()
    fireEvent.keyDown(document.body, { key: 'ArrowRight' })
    expect(ou()).toBe(SAISIE)
  })

  it('laisse Échap et les flèches aux réglages ouverts, puis les reprend', async () => {
    afficher()
    const bouton = screen.getByRole('button', { name: 'Réglages du thème' })
    await userEvent.click(bouton)
    fireEvent.keyDown(bouton, { key: 'ArrowRight' })
    expect(ou()).toBe(SAISIE)
    fireEvent.keyDown(bouton, { key: 'Escape' })
    expect(bouton).toHaveAttribute('aria-expanded', 'false')
    expect(ou()).toBe(SAISIE)
    fireEvent.keyDown(bouton, { key: 'Escape' })
    expect(ou()).toBe('/')
  })
})
