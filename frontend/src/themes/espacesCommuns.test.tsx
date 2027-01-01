import { fireEvent, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

import { rendre } from '../test/rendu'
import { EspaceMarinePapier } from './papier/espaces/EspaceMarine'
import { EspaceMarineCommun, type PropsCoque } from './espacesCommuns'

function CoqueNue({ entete, children }: PropsCoque) {
  return (
    <main>
      {entete}
      {children}
    </main>
  )
}

const vues = { Conditions: () => null }

it('laisse le monde choisir l’encre de chaque plage, sauf celle qui a sa plaque', async () => {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (requete) =>
    (requete as Request).url.includes('/spots')
      ? Response.json([
          { id: 1, nom: 'Ouistreham' },
          { id: 2, nom: 'Colleville' },
        ])
      : new Promise<Response>(() => {}),
  )
  rendre(<EspaceMarineCommun Coque={CoqueNue} vues={vues} />)

  const choisie = await screen.findByRole('radio', { name: 'Ouistreham' })
  const autre = screen.getByRole('radio', { name: 'Colleville' })
  expect(choisie).not.toHaveAttribute('data-encre')
  expect(autre).toHaveAttribute('data-encre', 'clair')

  fireEvent.click(autre)
  expect(autre).not.toHaveAttribute('data-encre')
  expect(choisie).toHaveAttribute('data-encre', 'clair')
})

const enPanne = () => <EspaceMarineCommun Coque={CoqueNue} vues={vues} />
it.each([
  ['commune', enPanne, '/assistant'],
  ['commune', enPanne, '/carte'],
  ['commune', enPanne, '/carnet'],
  ['Papier', EspaceMarinePapier, '/carnet'],
])(
  'sans la liste des plages, la coque %s le dit au lieu d’une page vide (%#)',
  async (_, Espace, adresse) => {
    let panne = true
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (requete) => {
      if (!(requete as Request).url.includes('/spots')) return new Promise<Response>(() => {})
      return panne
        ? Response.json({ detail: 'Plages illisibles.' }, { status: 500 })
        : Response.json([{ id: 1, nom: 'Ouistreham' }])
    })
    rendre(<Espace />, { adresse })

    expect(await screen.findByRole('alert')).toHaveTextContent('Plages illisibles.')
    panne = false
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByRole('radio', { name: 'Ouistreham' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  },
)
