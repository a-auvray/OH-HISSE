import { act, configure, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useTheme } from './contexte'
import { FournisseurTheme } from './FournisseurTheme'
import { Selecteur } from './Selecteur'
import type { MetaTheme, Theme } from './types'

// Sous charge (CI, machine occupée), le premier rendu peut dépasser la seconde par défaut.
configure({ asyncUtilTimeout: 15_000 })
// Idem pour le test lui-même : la suite compte maintenant des dizaines de fichiers jsdom en parallèle.
vi.setConfig({ testTimeout: 20_000 })

const vide = () => null

function fabrique(id: string, liberer?: () => void): { meta: MetaTheme; theme: Theme } {
  const theme: Theme = {
    Accueil: vide,
    Espaces: { streetlifting: vide, marine: vide, 'vie-courante': vide, objectifs: vide },
    Scene: vide,
    Coque: vide,
    liberer,
  }
  const meta: MetaTheme = {
    id,
    nom: id.toUpperCase(),
    description: `Thème ${id}`,
    apercu: ['#000', '#fff'],
    charger: vi.fn(async () => ({ default: theme })),
  }
  return { meta, theme }
}

function Sonde() {
  const { id, theme, enChangement, erreur, animation } = useTheme()
  return (
    <p data-testid="etat">
      {[id, theme ? 'charge' : 'attente', enChangement ? 'change' : 'repos', erreur ?? '-', animation].join(
        '|',
      )}
    </p>
  )
}

const etat = () => screen.getByTestId('etat').textContent

describe('FournisseurTheme', () => {
  const CLE = 'oh-hisse.themes.v3'
  const partirDePapier = () => localStorage.setItem(CLE, JSON.stringify({ theme: 'papier' }))

  beforeEach(() => {
    localStorage.clear()
    delete document.documentElement.dataset.theme
  })

  it('charge le thème par défaut au démarrage et le pose sur la page', async () => {
    const a = fabrique('papier')
    render(
      <FournisseurTheme themes={[a.meta]} dureeVoile={0}>
        <Sonde />
      </FournisseurTheme>,
    )
    await waitFor(() => expect(etat()).toBe('papier|charge|repos|-|cinema'))
    expect(document.documentElement.dataset.theme).toBe('papier')
  })

  it('démarre sur Le large sans rien mémoriser tant qu’on n’a rien choisi', async () => {
    const a = fabrique('papier')
    const b = fabrique('large')
    render(
      <FournisseurTheme themes={[a.meta, b.meta]} dureeVoile={0}>
        <Sonde />
      </FournisseurTheme>,
    )

    await waitFor(() => expect(etat()).toBe('large|charge|repos|-|cinema'))
    expect(a.meta.charger).not.toHaveBeenCalled()
    expect(localStorage.getItem(CLE)).toBeNull()
  })

  it('retombe sur Papier si Le large ne se charge pas', async () => {
    const a = fabrique('papier')
    const b = fabrique('large')
    b.meta.charger = vi.fn(async () => {
      throw new Error('réseau')
    })
    render(
      <FournisseurTheme themes={[a.meta, b.meta]} dureeVoile={0}>
        <Sonde />
      </FournisseurTheme>,
    )

    await waitFor(() => expect(etat()).toBe('papier|charge|repos|-|cinema'))
  })

  it('montre Le large une fois à qui avait un autre thème, sans effacer l’ancien réglage', async () => {
    const ancienne = JSON.stringify({ theme: 'autre', animation: 'sobre' })
    localStorage.setItem('oh-hisse.themes.v2', ancienne)
    const themes = [fabrique('papier').meta, fabrique('autre').meta, fabrique('large').meta]
    render(
      <FournisseurTheme themes={themes} dureeVoile={0}>
        <Sonde />
        <Selecteur />
      </FournisseurTheme>,
    )
    await waitFor(() => expect(etat()).toBe('large|charge|repos|-|sobre'))
    // Un nouveau choix est respecté, et l'ancien réglage n'est jamais effacé.
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Réglages du thème' }))
    await user.click(screen.getByRole('button', { name: /^AUTRE/ }))
    await waitFor(() => expect(etat()).toContain('autre|charge|repos'))
    expect(JSON.parse(localStorage.getItem(CLE) ?? '{}')).toMatchObject({ theme: 'autre' })
    expect(localStorage.getItem('oh-hisse.themes.v2')).toBe(ancienne)
  })

  it('reprend le thème mémorisé, et ignore un thème devenu inconnu', async () => {
    const a = fabrique('papier')
    const b = fabrique('autre')
    localStorage.setItem('oh-hisse.themes.v3', JSON.stringify({ theme: 'autre', animation: 'sobre' }))
    render(
      <FournisseurTheme themes={[a.meta, b.meta]} dureeVoile={0}>
        <Sonde />
      </FournisseurTheme>,
    )
    await waitFor(() => expect(etat()).toBe('autre|charge|repos|-|sobre'))
    expect(a.meta.charger).not.toHaveBeenCalled()

    localStorage.setItem('oh-hisse.themes.v3', JSON.stringify({ theme: 'disparu' }))
  })

  it('retombe sur le thème par défaut si le thème mémorisé ne se charge pas', async () => {
    const a = fabrique('papier')
    const b = fabrique('autre')
    b.meta.charger = vi.fn(async () => {
      throw new Error('réseau')
    })
    localStorage.setItem('oh-hisse.themes.v3', JSON.stringify({ theme: 'autre' }))
    render(
      <FournisseurTheme themes={[a.meta, b.meta]} dureeVoile={0}>
        <Sonde />
      </FournisseurTheme>,
    )
    await waitFor(() => expect(etat()).toBe('papier|charge|repos|-|cinema'))
  })

  it('change de thème, mémorise le choix et libère l’ancien', async () => {
    partirDePapier()
    const liberer = vi.fn()
    const a = fabrique('papier', liberer)
    const b = fabrique('autre')
    render(
      <FournisseurTheme themes={[a.meta, b.meta]} dureeVoile={0}>
        <Sonde />
        <Selecteur />
      </FournisseurTheme>,
    )
    await waitFor(() => expect(etat()).toContain('papier|charge'))
    expect(b.meta.charger).not.toHaveBeenCalled()

    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Réglages du thème' }))
    await user.click(screen.getByRole('button', { name: /^AUTRE/ }))

    await waitFor(() => expect(etat()).toBe('autre|charge|repos|-|cinema'))
    expect(document.documentElement.dataset.theme).toBe('autre')
    expect(liberer).toHaveBeenCalledTimes(1)
    expect(JSON.parse(localStorage.getItem('oh-hisse.themes.v3') ?? '{}')).toMatchObject({ theme: 'autre' })
  })

  it('garde le thème en place quand le nouveau ne se charge pas, puis réessaie', async () => {
    partirDePapier()
    const a = fabrique('papier')
    const b = fabrique('autre')
    let echec = true
    b.meta.charger = vi.fn(async () => {
      if (echec) throw new Error('réseau')
      return { default: b.theme }
    })
    render(
      <FournisseurTheme themes={[a.meta, b.meta]} dureeVoile={0}>
        <Sonde />
        <Selecteur />
      </FournisseurTheme>,
    )
    await waitFor(() => expect(etat()).toContain('papier|charge'))
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Réglages du thème' }))
    await user.click(screen.getByRole('button', { name: /^AUTRE/ }))

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Le précédent reste en place'))
    expect(etat()).toContain('papier|charge')

    echec = false
    await user.click(screen.getByRole('button', { name: /^AUTRE/ }))
    await waitFor(() => expect(etat()).toContain('autre|charge|repos'))
  })

  it('télécharge un thème au survol sans l’activer', async () => {
    partirDePapier()
    const a = fabrique('papier')
    const b = fabrique('autre')
    render(
      <FournisseurTheme themes={[a.meta, b.meta]} dureeVoile={0}>
        <Sonde />
        <Selecteur />
      </FournisseurTheme>,
    )
    await waitFor(() => expect(etat()).toContain('papier|charge'))
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Réglages du thème' }))
    await user.hover(screen.getByRole('button', { name: /^AUTRE/ }))

    expect(b.meta.charger).toHaveBeenCalledTimes(1)
    expect(etat()).toContain('papier|charge')
  })

  it('règle le niveau d’animation', async () => {
    partirDePapier()
    const a = fabrique('papier')
    const b = fabrique('autre')
    render(
      <FournisseurTheme themes={[a.meta, b.meta]} dureeVoile={0}>
        <Sonde />
        <Selecteur />
      </FournisseurTheme>,
    )
    await waitFor(() => expect(etat()).toContain('papier|charge'))
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Réglages du thème' }))

    await user.click(screen.getByRole('radio', { name: 'Immobile' }))
    await act(async () => undefined)
    expect(document.documentElement.dataset.animations).toBe('immobile')
    expect(etat()).toContain('immobile')
  })
})
