import { describe, expect, it } from 'vitest'

import { ESPACES } from '../espaces/espaces'
import { THEME_PAR_DEFAUT, THEMES } from './registre'

/**
 * Garde-fou commun à tous les thèmes : chacun doit fournir l'accueil, les
 * quatre espaces et sa transition. L'oubli d'une pièce fait échouer la CI
 * avant qu'un visiteur ne tombe sur une page vide.
 */
describe('contrat des thèmes', () => {
  it('a des identifiants uniques et un thème par défaut', () => {
    const ids = THEMES.map((t) => t.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids).toContain(THEME_PAR_DEFAUT)
  })

  it.each(THEMES.map((t) => [t.id, t] as const))(
    '« %s » est complet',
    async (_id, meta) => {
      expect(meta.nom).not.toBe('')
      expect(meta.apercu.length).toBeGreaterThan(1)

      const { default: theme } = await meta.charger()
      expect(theme.Accueil).toBeTruthy()
      expect(theme.Scene).toBeTruthy()
      // Les thèmes clairs habillent aussi les pages hors espace ; sans coque, elles seraient noires chez eux.
      expect(Boolean(theme.Coque), 'coque').toBe(meta.id !== 'classique')
      for (const espace of ESPACES) {
        expect(theme.Espaces[espace.id], `espace « ${espace.id} » manquant`).toBeTruthy()
      }
      // Importer tout un thème (polices, styles, accueil) est long : on laisse de la marge aux machines chargées.
    },
    30_000,
  )
})
