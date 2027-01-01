import type { MetaTheme } from './types'

/**
 * Les thèmes disponibles. Ajouter un thème = un dossier `themes/<id>/` qui
 * exporte un `Theme` par défaut, plus une ligne ici. Le `import()` garde son
 * code hors du paquet de départ.
 */
export const THEMES: readonly MetaTheme[] = [
  {
    id: 'large',
    nom: 'Le large',
    description: 'Sombre. Ta côte, peinte à l’heure et au ciel du moment.',
    apercu: ['#0d3a5c', '#ffb48c', '#f6f2e7', '#ffc46b'],
    charger: () => import('./large').then((m) => m.pret.then(() => m)),
  },
  {
    id: 'papier',
    nom: 'Papier',
    description: 'Clair. Une feuille crème aux bords repliés. Il a aussi un mode soir.',
    apercu: ['#efe9dd', '#b4471a', '#0067a5', '#2f6e5a', '#6a4c9c'],
    charger: () => import('./papier'),
  },
]

/** Le thème des nouveaux visiteurs, et celui sur lequel on retombe si le choisi ne se charge pas. */
export const THEME_PAR_DEFAUT = 'large'
export const THEME_DE_SECOURS = 'papier'

export function metaTheme(id: string, themes: readonly MetaTheme[] = THEMES): MetaTheme | undefined {
  return themes.find((t) => t.id === id)
}
