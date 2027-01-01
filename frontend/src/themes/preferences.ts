import { type Ciel, lireCiel } from './ambiances'
import { metaTheme, THEME_PAR_DEFAUT } from './registre'
import type { MetaTheme, NiveauAnimation } from './types'

// « v3 » : Le large est arrivé et devient le style de l'appli. On le montre une fois à ceux qui avaient choisi un
// autre thème ; l'ancienne clé n'est jamais effacée.
export const CLE_PREFERENCES = 'oh-hisse.themes.v3'
const ANCIENNE_CLE = 'oh-hisse.themes.v2'

export interface Preferences {
  theme: string
  animation: NiveauAnimation
  /** Le ciel du décor, dans Le large : le vrai, ou un autre choisi. */
  ciel: Ciel
}

const NIVEAUX: readonly NiveauAnimation[] = ['cinema', 'sobre', 'immobile']

/** Réglages mémorisés dans ce navigateur ; tout ce qui est inconnu ou abîmé retombe sur le défaut. */
export function lirePreferences(themes?: readonly MetaTheme[]): Preferences {
  const defaut: Preferences = { theme: THEME_PAR_DEFAUT, animation: 'cinema', ciel: 'direct' }
  try {
    const actuel = localStorage.getItem(CLE_PREFERENCES)
    const brut: unknown = JSON.parse(actuel ?? localStorage.getItem(ANCIENNE_CLE) ?? 'null')
    if (typeof brut !== 'object' || brut === null) return defaut
    const { theme, animation, ciel } = brut as Record<string, unknown>
    const choisi = typeof theme === 'string' && metaTheme(theme, themes) ? theme : null
    return {
      theme: (actuel === null ? null : choisi) ?? defaut.theme,
      animation: NIVEAUX.find((n) => n === animation) ?? defaut.animation,
      ciel: lireCiel(ciel),
    }
  } catch {
    return defaut
  }
}

export function ecrirePreferences(preferences: Preferences): void {
  try {
    localStorage.setItem(CLE_PREFERENCES, JSON.stringify(preferences))
  } catch {
    // Stockage indisponible (navigation privée…) : le réglage vaut pour cette visite seulement.
  }
}
