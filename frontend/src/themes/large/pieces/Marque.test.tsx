import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { COULEUR_TYPE } from './couleurs'
import { Marque } from './Marque'

describe('Le signe d’un type de séance', () => {
  it('est différent pour chacun, et muet pour les lecteurs d’écran : le nom du type est écrit à côté', () => {
    const types = Object.keys(COULEUR_TYPE) as (keyof typeof COULEUR_TYPE)[]
    const { container } = render(types.map((t) => <Marque key={t} type={t} />))
    const signes = [...container.querySelectorAll('path')].map((p) => p.getAttribute('d'))
    expect(new Set(signes).size).toBe(4)
    expect(container.querySelectorAll('svg[aria-hidden="true"]')).toHaveLength(4)
  })
})
