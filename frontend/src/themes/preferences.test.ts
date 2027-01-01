import { beforeEach, describe, expect, it } from 'vitest'

import { CLE_PREFERENCES, ecrirePreferences, lirePreferences } from './preferences'

describe('le ciel mémorisé', () => {
  beforeEach(() => localStorage.clear())

  it('est le vrai ciel par défaut, et pour des préférences d’avant ce réglage', () => {
    expect(lirePreferences().ciel).toBe('direct')
    localStorage.setItem(CLE_PREFERENCES, JSON.stringify({ theme: 'large', favoris: [], animation: 'sobre' }))
    expect(lirePreferences()).toEqual({ theme: 'large', animation: 'sobre', ciel: 'direct' })
  })

  it.each(['ouragan', 3, null, {}])('revient au vrai ciel devant une valeur inconnue (%s)', (ciel) => {
    localStorage.setItem(CLE_PREFERENCES, JSON.stringify({ theme: 'large', animation: 'sobre', ciel }))
    expect(lirePreferences()).toMatchObject({ theme: 'large', animation: 'sobre', ciel: 'direct' })
  })

  it('se retrouve d’une visite à l’autre', () => {
    ecrirePreferences({ theme: 'large', animation: 'cinema', ciel: 'tempete' })
    expect(lirePreferences().ciel).toBe('tempete')
  })
})

describe('un thème retiré', () => {
  it.each(['classique', 'estampe', 'matiere'])(
    '« %s » mémorisé ouvre Le large, avec ses autres réglages',
    (theme) => {
      localStorage.setItem(
        CLE_PREFERENCES,
        JSON.stringify({ theme, favoris: [theme], animation: 'sobre', ciel: 'nuit' }),
      )
      expect(lirePreferences()).toEqual({ theme: 'large', animation: 'sobre', ciel: 'nuit' })
    },
  )
})
