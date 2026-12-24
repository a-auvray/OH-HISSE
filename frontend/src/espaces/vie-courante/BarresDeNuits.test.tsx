import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'

import type { Nuit } from '../../api/types'
import { BarresDeNuits } from './BarresDeNuits'
import { basculer } from './etat'

const JOURS = ['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23']
const nuit = (date: string, heures: number): Nuit => ({
  id: Number(date.slice(-2)),
  date,
  heures,
  qualite: null,
})
const NUITS = [nuit('2026-12-20', 7.5), nuit('2026-12-21', 1.25), nuit('2026-12-23', 11)]

function Essai({ nuits = NUITS, jours = JOURS }: { nuits?: Nuit[]; jours?: string[] }) {
  const [ouvertes, setOuvertes] = useState<ReadonlySet<string>>(new Set())
  return (
    <BarresDeNuits
      jours={jours}
      nuits={nuits}
      ouvertes={ouvertes}
      onBasculer={(d) => setOuvertes((avant) => basculer(avant, d))}
    />
  )
}

const bouton = (nom: string) => screen.getByRole('button', { name: nom })

describe('barres de nuits', () => {
  it('donne un bouton par nuit notée, avec sa date et sa durée, et rien à toucher les autres jours', () => {
    render(<Essai />)

    const noms = screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'))
    expect(noms).toEqual([
      'dimanche 20 décembre : 7 h 30',
      'lundi 21 décembre : 1 h 15',
      'mercredi 23 décembre : 11 h',
    ])
    expect(screen.getAllByTitle('Pas notée')).toHaveLength(1)
  })

  it('affiche la durée sur la barre à l’appui, la garde, et la retire au suivant', () => {
    render(<Essai />)
    const b = bouton('dimanche 20 décembre : 7 h 30')
    expect(b).toHaveAttribute('aria-pressed', 'false')
    expect(screen.queryByText('7 h 30')).not.toBeInTheDocument()

    fireEvent.click(b)
    expect(b).toHaveAttribute('aria-pressed', 'true')
    fireEvent.pointerLeave(b)
    fireEvent.blur(b)
    expect(within(b).getByText('7 h 30')).toBeInTheDocument()

    fireEvent.click(b)
    expect(b).toHaveAttribute('aria-pressed', 'false')
    expect(screen.queryByText('7 h 30')).not.toBeInTheDocument()
  })

  it('garde plusieurs durées ouvertes à la fois', () => {
    render(<Essai />)

    fireEvent.click(bouton('dimanche 20 décembre : 7 h 30'))
    fireEvent.click(bouton('mercredi 23 décembre : 11 h'))

    expect(screen.getByText('7 h 30')).toBeInTheDocument()
    expect(screen.getByText('11 h')).toBeInTheDocument()
  })

  it('s’utilise au clavier', async () => {
    const utilisateur = userEvent.setup()
    render(<Essai />)

    await utilisateur.tab()
    expect(bouton('dimanche 20 décembre : 7 h 30')).toHaveFocus()
    await utilisateur.keyboard('{Enter}')
    expect(screen.getByText('7 h 30')).toBeInTheDocument()
    await utilisateur.keyboard(' ')
    expect(screen.queryByText('7 h 30')).not.toBeInTheDocument()
  })

  it('pose la durée au-dessus d’une barre trop courte pour la porter', () => {
    render(<Essai />)

    fireEvent.click(bouton('lundi 21 décembre : 1 h 15'))
    fireEvent.click(bouton('dimanche 20 décembre : 7 h 30'))

    expect(screen.getByText('1 h 15')).toHaveAttribute('data-au-dessus')
    expect(screen.getByText('7 h 30')).not.toHaveAttribute('data-au-dessus')
  })

  it('montre une nuit blanche comme une vraie nuit', () => {
    render(<Essai nuits={[nuit('2026-12-20', 0)]} />)

    expect(bouton('dimanche 20 décembre : 0 h')).toBeInTheDocument()
  })

  it('n’affiche aucun bouton sans nuit notée', () => {
    render(<Essai nuits={[]} />)

    expect(screen.queryAllByRole('button')).toHaveLength(0)
    expect(screen.getAllByTitle('Pas notée')).toHaveLength(4)
  })
})
