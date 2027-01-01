import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import type { ObjectifLu } from '../../api/types'
import { Explications } from './Explications'

const montrer = (modif: object = {}) =>
  render(
    <Explications
      objectif={
        {
          id: 3,
          valeur_cible_kg: 45,
          charge_externe: false,
          depart_kg: 40,
          revision: { cible_kg: 40, niveau_kg: 39, sens: 'baisse', raison: '2 séances plus dures que prévu' },
          progression: { e1rm_lest_kg: 42, le: '2026-12-11', pourcentage: 40, depart_kg: 40 },
          calcul: null,
          ...modif,
        } as ObjectifLu
      }
    />,
  )
const depli = (titre: string) => screen.getByText(titre).closest('details')!

describe('Ce qui justifie un objectif', () => {
  it('donne la valeur sans ouvrir, et la raison en ouvrant', async () => {
    montrer()
    expect(depli('Cible revue à la baisse').querySelector('summary')).toHaveTextContent('+40 kg')
    expect(depli('Le calcul').querySelector('summary')).toHaveTextContent('40 % du chemin')
    expect(depli('Le calcul')).not.toHaveAttribute('open')

    await userEvent.click(screen.getByText('Cible revue à la baisse'))
    expect(depli('Cible revue à la baisse')).toHaveAttribute('open')
    expect(screen.getByText(/2 séances plus dures que prévu\. Ta cible de \+45 kg est gardée/)).toBeVisible()
  })

  it('s’ouvre de lui-même quand il manque ton max de départ', () => {
    montrer({ depart_kg: null, progression: null, revision: null })
    expect(screen.queryByText(/Cible revue/)).not.toBeInTheDocument()
    expect(depli('Le calcul')).toHaveAttribute('open')
    expect(depli('Le calcul').querySelector('summary')).toHaveTextContent('départ à indiquer')
    expect(screen.getByRole('button', { name: 'indiquer mon max' })).toBeVisible()
  })

  it('ne prétend aucun chemin quand l’estimation dépasse déjà la cible', () => {
    montrer({
      depart_kg: null,
      progression: {
        e1rm_lest_kg: 46,
        le: '2026-12-11',
        pourcentage: 100,
        depart_kg: 46,
        depart_a_preciser: true,
      },
    })
    expect(depli('Le calcul')).toHaveAttribute('open')
    expect(screen.queryByText(/du chemin/)).not.toBeInTheDocument()
    expect(screen.queryByText('Chemin fait depuis')).not.toBeInTheDocument()
  })
})
