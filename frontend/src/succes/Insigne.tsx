import { useContext } from 'react'

import { ContexteTheme } from '../themes/contexte'
import { Medaille } from '../themes/large/hors-espace/Medaille'
import { avancement, type Succes } from './outils'
import styles from './Succes.module.css'

/** Une forme par catégorie : plaque (force), compas (mer), goutte (vie), cible (objectifs), sceau (secret). */
const FORMES: Record<Succes['categorie'], string> = {
  streetlifting: 'M32 8H68L92 32V68L68 92H32L8 68V32Z',
  marine: 'M50 7a43 43 0 1 1 -0.1 0Z',
  vie_courante: 'M50 5C70 28 88 44 88 62a38 32 0 0 1 -76 0C12 44 30 28 50 5Z',
  objectifs: 'M50 5L95 50L50 95L5 50Z',
  secret: 'M50 4L61 26L85 17L76 41L98 50L76 59L85 83L61 74L50 96L39 74L15 83L24 59L2 50L24 41L15 17L39 26Z',
}

export function Insigne({ succes }: { succes: Succes }) {
  const large = useContext(ContexteTheme)?.id === 'large'
  const { categorie, rarete, marque } = succes
  // Le large frappe ses succès dans le métal ; les autres thèmes gardent l'insigne dessiné.
  if (large) return <Medaille succes={succes} forme={FORMES[categorie]} />
  const obtenu = succes.obtenu_le !== null
  const part = obtenu ? 0 : avancement(succes)
  const taille = marque.length <= 2 ? 30 : marque.length === 3 ? 24 : 19
  return (
    <svg
      className={styles.insigne}
      viewBox="0 0 100 100"
      aria-hidden="true"
      data-categorie={categorie}
      data-rarete={rarete}
      data-obtenu={obtenu}
    >
      {rarete === 'mythique' && <circle className={styles.rayons} cx="50" cy="50" r="46" />}
      <path className={styles.fond} d={FORMES[categorie]} />
      {part > 0 && (
        <path className={styles.chemin} d={FORMES[categorie]} pathLength={1} strokeDasharray={`${part} 1`} />
      )}
      {rarete !== 'commun' && <circle className={styles.anneau} cx="50" cy="52" r="27" />}
      {(rarete === 'epique' || rarete === 'mythique') && (
        <circle className={styles.hachures} cx="50" cy="52" r="31.5" />
      )}
      <text className={styles.marque} x="50" y="53" fontSize={taille}>
        {marque}
      </text>
    </svg>
  )
}
