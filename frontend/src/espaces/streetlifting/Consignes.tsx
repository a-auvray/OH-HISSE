import { type ALaLettre, consignesDe } from './execution'

/** La prise, la pause et le repos d'un exercice, tels que le programme les demande. Commun à tous les thèmes. */
export function Consignes({ ligne }: { ligne: Omit<ALaLettre, 'series'> }) {
  const consignes = consignesDe(ligne)
  if (consignes.length === 0) return null
  return (
    <ul className="consignes-de-serie" aria-label="Comment le faire">
      {consignes.map((c) => (
        <li key={c.quoi}>
          {c.quoi} <b>{c.valeur}</b>
        </li>
      ))}
    </ul>
  )
}
