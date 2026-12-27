import type { ReglagesRappels } from '../../../api/types'
import { JOURS } from '../../../rappels/textes'

/** Où tombe une heure « 08:30 » dans la journée, de 0 à 1. */
export function place(heure: string): number {
  const [h = 0, m = 0] = heure.split(':').map(Number)
  return Number.isFinite(h + m) ? Math.max(0, Math.min(1, (h * 60 + m) / 1440)) : 0
}

export interface Mat {
  cle: 'saisie' | 'seance' | 'bilan'
  nom: string
  x: number
  /** Deux rappels trop proches se hissent l'un au-dessus de l'autre. */
  etage: number
  /** Près du bord droit, le pavillon flotte de l'autre côté. */
  gauche: boolean
}

/** Large comme un pavillon et son nom, en part de la journée. */
const LARGE = 0.26

/** Les rappels allumés, chacun à son heure. */
export function mats(r: ReglagesRappels): Mat[] {
  const tous = [
    { cle: 'saisie', nom: 'Poids et sommeil', actif: r.saisie, heure: r.saisie_heure },
    { cle: 'seance', nom: 'Séance', actif: r.seance, heure: r.seance_heure },
    { cle: 'bilan', nom: `Bilan, ${JOURS[r.bilan_jour] ?? ''}`, actif: r.bilan, heure: r.bilan_heure },
  ] as const
  const poses: (Mat & { de: number })[] = []
  for (const t of tous) {
    if (!t.actif) continue
    const x = place(t.heure)
    const gauche = x > 1 - LARGE
    const de = gauche ? x - LARGE : x
    let etage = 0
    while (poses.some((p) => p.etage === etage && Math.abs(p.de - de) < LARGE)) etage++
    poses.push({ cle: t.cle, nom: t.nom, x, etage, gauche, de })
  }
  return poses.map(({ cle, nom, x, etage, gauche }) => ({ cle, nom, x, etage, gauche }))
}

/** La plage où l'appli peut parler ; si elle passe minuit, en deux morceaux. */
export function plages(debut: string, fin: string): [number, number][] {
  const [a, b] = [place(debut), place(fin)]
  return a <= b
    ? [[a, b]]
    : [
        [0, b],
        [a, 1],
      ]
}
