import { lazy } from 'react'

// La carte (MapLibre) est lourde : elle n'est chargée qu'à l'ouverture de son onglet.
export const Carte = lazy(() => import('./Carte').then((m) => ({ default: m.Carte })))
