import { fireEvent, screen } from '@testing-library/react'
import { useLocation } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { rendre } from '../../../test/rendu'
import { ContexteTheme, type ContexteThemeValeur } from '../../contexte'
import { Coque } from '../Coque'

const theme = { id: 'large', animation: 'immobile', ciel: 'direct' } as unknown as ContexteThemeValeur

function Ou() {
  return <p data-testid="ou">{useLocation().pathname}</p>
}
const ou = () => screen.getByTestId('ou').textContent

function ouvrir(adresse: string, espace: 'streetlifting' | 'vie-courante' | 'marine' | 'objectifs') {
  return rendre(
    <ContexteTheme value={theme}>
      <Coque espace={espace} titre="Page" onglets={[{ chemin: adresse, libelle: 'Onglet', fin: true }]}>
        <p>du texte</p>
        <button type="button">un bouton</button>
        <div style={{ touchAction: 'none' }}>
          <span>une réglette</span>
        </div>
        <form>
          <label>
            Taille
            <input name="taille" defaultValue="" />
          </label>
        </form>
      </Coque>
      <Ou />
    </ContexteTheme>,
    { adresse },
  )
}

/** Tire de (dx, dy) pixels, sans élan : la fenêtre des tests mesure 1024 sur 768. */
function tirer(el: Element, dx: number, dy: number, plus: object = {}) {
  const souris = { pointerId: 1, pointerType: 'mouse', button: 0, ...plus }
  fireEvent.pointerDown(el, { ...souris, buttons: 1, clientX: 500, clientY: 400 })
  for (const k of [0.3, 0.7, 1])
    fireEvent.pointerMove(el, { ...souris, buttons: 1, clientX: 500 + dx * k, clientY: 400 + dy * k })
  fireEvent.pointerUp(el, { ...souris, buttons: 0, clientX: 500 + dx, clientY: 400 + dy })
}

describe('Le retour en tirant', () => {
  beforeEach(() => {
    localStorage.clear()
    HTMLElement.prototype.setPointerCapture = vi.fn()
    HTMLElement.prototype.hasPointerCapture = () => false
  })

  it.each([
    ['/streetlifting', 'streetlifting', -300, 0],
    ['/marine', 'marine', 300, 0],
    ['/vie-courante', 'vie-courante', 0, -300],
    ['/objectifs', 'objectifs', 0, 300],
    ['/compte', 'streetlifting', -300, 0],
  ] as const)('%s : le geste inverse ramène, les trois autres non', (adresse, espace, dx, dy) => {
    ouvrir(adresse, espace)
    const texte = screen.getByText('du texte')
    tirer(texte, -dx, -dy)
    tirer(texte, dy, dx)
    tirer(texte, -dy, -dx)
    expect(ou()).toBe(adresse)
    tirer(texte, dx, dy)
    expect(ou()).toBe('/')
  })

  it('ne part pas en deçà du seuil', () => {
    ouvrir('/streetlifting', 'streetlifting')
    tirer(screen.getByText('du texte'), -90, 0)
    expect(ou()).toBe('/streetlifting')
  })

  it.each(['un bouton', 'une réglette', 'Onglet'])('ne prend pas la main sur %s', (nom) => {
    ouvrir('/streetlifting', 'streetlifting')
    tirer(screen.getByText(nom), -400, 0)
    expect(ou()).toBe('/streetlifting')
  })

  it('laisse sélectionner le texte avec Maj', () => {
    ouvrir('/streetlifting', 'streetlifting')
    tirer(screen.getByText('du texte'), -400, 0, { shiftKey: true })
    expect(ou()).toBe('/streetlifting')
  })

  it('résiste tant qu’un formulaire n’est pas enregistré', () => {
    ouvrir('/compte', 'streetlifting')
    const champ = screen.getByLabelText('Taille')
    fireEvent.focus(champ)
    fireEvent.change(champ, { target: { value: '178' } })
    tirer(screen.getByText('du texte'), -400, 0)
    expect(ou()).toBe('/compte')
    fireEvent.change(champ, { target: { value: '' } })
    tirer(screen.getByText('du texte'), -400, 0)
    expect(ou()).toBe('/')
  })
})
