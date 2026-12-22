import type { SeanceDuJour } from '../../api/types'

/** L'isolation prévue par le programme : comme dans la saisie, seul le nombre de séries compte. */
export function RenfoPrevu({ renfo }: { renfo: SeanceDuJour['renfo'] }) {
  if (!renfo?.length) return null
  return (
    <p className="renfo-prevu">
      <strong>Isolation :</strong> {renfo.map((r) => `${r.exercice}, ${r.series} séries`).join(' · ')}
    </p>
  )
}
