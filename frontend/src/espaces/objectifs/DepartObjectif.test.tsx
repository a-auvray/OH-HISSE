import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import type { ObjectifLu } from '../../api/types'
import { DepartObjectif } from './DepartObjectif'
import { OBJECTIFS_MODIFIES } from './useObjectifs'

const objectif = (modif: Partial<ObjectifLu>) =>
  ({ id: 3, charge_externe: false, progression: null, depart_kg: null, ...modif }) as ObjectifLu

describe('Départ d’un objectif', () => {
  it('dit quand le départ n’est qu’une estimation', () => {
    const progression = {
      e1rm_lest_kg: 45,
      le: '2026-12-01',
      pourcentage: 0,
      cible_atteinte: false,
      depart_kg: 45,
    }

    render(<DepartObjectif objectif={objectif({ progression })} />)

    expect(screen.getByRole('definition')).toHaveTextContent('+45 kg (estimé)')
  })

  it('enregistre le max qu’on indique et fait relire les objectifs', async () => {
    const envois: unknown[] = []
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (requete) => {
      const r = requete instanceof Request ? requete : new Request(String(requete))
      envois.push([new URL(r.url).pathname, await r.json()])
      return Response.json({})
    })
    const relire = vi.fn()
    window.addEventListener(OBJECTIFS_MODIFIES, relire)
    render(<DepartObjectif objectif={objectif({})} />)

    await userEvent.click(screen.getByRole('button', { name: 'indiquer mon max' }))
    await userEvent.type(screen.getByRole('textbox', { name: /Mon max actuel/ }), '37,5')
    await userEvent.click(screen.getByRole('button', { name: 'OK' }))

    await waitFor(() => expect(relire).toHaveBeenCalled())
    expect(envois).toEqual([['/api/objectifs/3/depart', { depart_kg: 37.5 }]])
    window.removeEventListener(OBJECTIFS_MODIFIES, relire)
  })
})
