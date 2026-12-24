import type { Bande } from './periodes'
import styles from './Periodes.module.css'

/** Les périodes coloriées, derrière une courbe ou des barres : elles disent pourquoi il n'y a rien à cet endroit. */
export function Bandes({
  bandes = [],
  largeur,
  hauteur,
}: {
  bandes?: readonly Bande[] | undefined
  largeur: number
  hauteur: number
}) {
  return bandes.map((b) => (
    <g key={b.id} data-periode={b.couleur}>
      <rect
        className={styles.bande}
        x={b.de * largeur}
        width={Math.max(2, (b.a - b.de) * largeur)}
        height={hauteur}
      />
      <line className={styles.bord} x1={b.de * largeur} x2={b.a * largeur} y1={1} y2={1} />
    </g>
  ))
}
