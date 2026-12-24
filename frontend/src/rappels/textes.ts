import type { RappelEnCours } from '../api/types'

export type ChoixReport = RappelEnCours['reports'][number]['choix']

export const LIBELLES: Record<ChoixReport, string> = {
  '30min': 'Dans 30 min',
  '1h': 'Dans 1 h',
  soir: 'Ce soir',
}

/** Du lundi (0) au dimanche (6), comme le serveur. */
export const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche']

const PARIS = 'Europe/Paris'
const jour = (d: Date) => d.toLocaleDateString('fr-FR', { timeZone: PARIS })

/** « à 19 h », « à 10 h 30 », « demain à 8 h » (heure de Paris). */
export function heure(instant: string, maintenant = new Date()): string {
  const date = new Date(instant)
  const [h, m] = date
    .toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: PARIS })
    .split(':')
  const texte = `à ${Number(h)} h${m === '00' ? '' : ` ${m}`}`
  return jour(date) === jour(maintenant) ? texte : `demain ${texte}`
}
