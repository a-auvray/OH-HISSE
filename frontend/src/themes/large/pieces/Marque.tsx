import type { TypeSeance } from '../../../api/types'
import { COULEUR_TYPE } from './couleurs'
import styles from './Marque.module.css'

export { COULEUR_TYPE }

/** Un signe par type, pour que la couleur ne soit jamais seule à le dire. */
const SIGNES: Readonly<Record<TypeSeance, string>> = {
  force: 'M8 1.5 15 14H1z',
  volume: 'M1 2h14v3H1zM1 6.5h14v3H1zM1 11h14v3H1z',
  poids_de_corps: 'M8 1.4a6.6 6.6 0 1 1 0 13.2A6.6 6.6 0 0 1 8 1.4z',
  test: 'M8 0l2.3 5.3L16 6l-4.2 3.8L13 15.5 8 12.6 3 15.5l1.2-5.7L0 6l5.7-.7z',
}

/**
 * Le signe d'un type de séance : triangle pour la force, trois barres pour le volume, rond pour le poids de
 * corps, étoile pour le test. Seul, il a la couleur du type ; `encre` lui donne celle du texte voisin (sur
 * une peinture) ; `peinte` le pose en sombre sur un carré de peinture. Le nom du type s'écrit à côté.
 */
export function Marque({
  type,
  forme = 'seule',
  className,
}: {
  type: TypeSeance | null | undefined
  forme?: 'seule' | 'encre' | 'peinte'
  className?: string | undefined
}) {
  const t = type ?? 'volume'
  const signe = (
    <svg
      className={[styles.signe, forme !== 'peinte' && className].filter(Boolean).join(' ')}
      viewBox="0 0 16 16"
      style={forme === 'seule' ? { color: COULEUR_TYPE[t] } : undefined}
      aria-hidden="true"
    >
      <path d={SIGNES[t]} />
    </svg>
  )
  if (forme !== 'peinte') return signe
  return (
    <span
      className={[styles.peinte, className].filter(Boolean).join(' ')}
      style={{ background: COULEUR_TYPE[t] }}
    >
      {signe}
    </span>
  )
}
