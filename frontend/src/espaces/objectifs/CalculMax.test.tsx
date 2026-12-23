import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import type { ObjectifLu } from '../../api/types'
import { CalculMax } from './CalculMax'

const CALCUL = {
  meilleure: { date: '2026-12-01', max_kg: 43.8 },
  compte_depuis: '2026-12-08',
  niveau_kg: 39,
  niveau_mesures: [
    { date: '2026-12-01', max_kg: 43.8 },
    { date: '2026-12-11', max_kg: 37.3 },
  ],
  niveau_plafond: { date: '2026-12-21', max_kg: 39 },
}
const montrer = (calcul: object | null, modif: object = {}) =>
  render(
    <CalculMax
      objectif={
        {
          charge_externe: false,
          progression: { e1rm_lest_kg: 37.3, le: '2026-12-11' },
          calcul,
          ...modif,
        } as ObjectifLu
      }
    />,
  )

describe('D’où viennent les chiffres d’un objectif', () => {
  it('distingue le max de l’Analyse, la progression et le niveau', () => {
    montrer(CALCUL)

    const [analyse, progression, niveau] = screen.getAllByRole('listitem', { hidden: true })
    expect(analyse).toHaveTextContent('+43,8 kg : le max estimé de l’onglet Analyse')
    expect(progression).toHaveTextContent('+37,3 kg : le chiffre de cet objectif')
    expect(progression).toHaveTextContent(/depuis le 8 déc.*, le jour où tu as indiqué ton max/)
    expect(niveau).toHaveTextContent('+39 kg : ton niveau actuel')
    // (43,8 + 37,3) / 2 = 40,55
    expect(niveau).toHaveTextContent(/\+43,8 kg le 1 déc\.?, \+37,3 kg le 11 déc\.?, soit \+40,6 kg/)
    expect(niveau).toHaveTextContent(/cluster du 21 déc\.?, fait à fond, le limite à \+39 kg/)
  })

  it('ne répète pas un chiffre identique, et parle en kg à la barre pour une charge externe', () => {
    montrer(
      { ...CALCUL, niveau_mesures: [CALCUL.meilleure], niveau_plafond: null, niveau_kg: 43.8 },
      { charge_externe: true, progression: { e1rm_lest_kg: 43.8, le: '2026-12-01' } },
    )

    const lignes = screen.getAllByRole('listitem', { hidden: true })
    expect(lignes).toHaveLength(2)
    expect(lignes[1]).toHaveTextContent('Il part de ta dernière mesure : 43,8 kg')
    expect(lignes[1]).not.toHaveTextContent(/cluster|poids retiré/)
  })

  it('tait le niveau sans mesure récente, et se tait sans aucune mesure', () => {
    const { unmount } = montrer(
      { ...CALCUL, compte_depuis: null, niveau_kg: null, niveau_mesures: [], niveau_plafond: null },
      { progression: null },
    )
    expect(screen.getAllByRole('listitem', { hidden: true })).toHaveLength(1)
    unmount()

    expect(montrer(null).container).toBeEmptyDOMElement()
  })
})
