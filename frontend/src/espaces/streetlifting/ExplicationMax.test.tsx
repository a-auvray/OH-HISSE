import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { ExplicationMax } from './ExplicationMax'

const TRACTION = {
  date: '2026-12-01',
  charge_externe: false,
  poids_du_corps_kg: 77,
  reps: 5,
  lest_kg: 22,
  rpe: 9,
  en_reserve: 1,
  effort: 6,
  charge_soulevee_kg: 99,
  pourcentage: 83.7,
  total_kg: 118.3,
  max_kg: 41.3,
  bas_kg: 37.7,
  haut_kg: 45.1,
  fiabilite: 'bonne',
  courbe: 'generale',
  sous_estime: false,
  seances_mesurees: 1,
  reel_kg: 22,
  reel_reps: 5,
  reel_date: '2026-12-01',
  single_kg: null,
}

const repondre = (corps: unknown) =>
  vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json(corps))

describe('Calcul du max estimé', () => {
  it('compte le poids du corps au lest, avec les nombres de la série', async () => {
    repondre(TRACTION)

    render(<ExplicationMax exerciceId={1} />)

    const calcul = await screen.findByRole('region', { name: 'Calcul du max estimé' })
    expect(calcul).toHaveTextContent('Max estimé : +41,3 kg de lest')
    expect(calcul).toHaveTextContent('entre +37,7 kg et +45,1 kg · fiabilité bonne')
    expect(calcul).toHaveTextContent('77 kg (toi) + 22 kg (lest) = 99 kg')
    expect(calcul).toHaveTextContent('5 faites + 1 en réserve = 6 répétitions possibles, soit 83,7 %')
    // Le calcul affiché doit tomber juste quand on le refait : pas de pourcentage arrondi en route.
    expect(calcul).toHaveTextContent('99 kg ÷ 83,7 % = 118,3 kg au total')
    expect(calcul).toHaveTextContent('table RPE de Tuchscherer')
    expect(calcul).toHaveTextContent('Estimation provisoire : elle repose sur 1 séance')
    expect(calcul).toHaveTextContent('+22 kg × 5')
    expect(calcul).toHaveTextContent('jamais essayé')
  })

  it('ne compte pas le poids du corps à la barre, et cite la source du développé', async () => {
    repondre({
      ...TRACTION,
      charge_externe: true,
      poids_du_corps_kg: null,
      lest_kg: 100,
      charge_soulevee_kg: 100,
      max_kg: 119.4,
      courbe: 'developpe',
    })

    render(<ExplicationMax exerciceId={4} />)

    const calcul = await screen.findByRole('region', { name: 'Calcul du max estimé' })
    expect(calcul).toHaveTextContent('Max estimé : 119,4 kg à la barre')
    expect(calcul).toHaveTextContent('Ton poids ne compte pas')
    expect(calcul).toHaveTextContent('Nuzzo et al., 2023')
    expect(calcul).not.toHaveTextContent('lest')
  })

  it('prévient que le soulevé de terre est souvent sous-estimé', async () => {
    repondre({ ...TRACTION, charge_externe: true, sous_estime: true })

    render(<ExplicationMax exerciceId={5} />)

    expect(await screen.findByText(/sous-estiment souvent/)).toBeInTheDocument()
  })

  it('montre le réel, sans estimation, quand les séries sont trop longues', async () => {
    repondre({
      charge_externe: false,
      reel_kg: 15,
      reel_reps: 12,
      reel_date: '2026-12-21',
      effort_max: 10,
      rpe_min: 7,
    })

    render(<ExplicationMax exerciceId={2} />)

    const bloc = await screen.findByRole('region', { name: 'Pas de max fiable' })
    expect(bloc).toHaveTextContent('+15 kg × 12')
    expect(bloc).toHaveTextContent('ne dépassent pas 10')
    expect(bloc).not.toHaveTextContent('Max estimé')
  })

  it('dit ce qu’il manque quand il n’y a pas de max', async () => {
    repondre(null)

    render(<ExplicationMax exerciceId={2} />)

    expect(await screen.findByText(/effort d’au moins 7 sur 10/)).toBeInTheDocument()
  })
})
