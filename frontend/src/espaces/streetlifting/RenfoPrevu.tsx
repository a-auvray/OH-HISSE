import type { SeanceDuJour } from '../../api/types'
import { direRenfo } from './execution'

/** L'isolation prévue par le programme. Dans la saisie, seul le nombre de séries se note. */
export function RenfoPrevu({ renfo }: { renfo: SeanceDuJour['renfo'] }) {
  if (!renfo?.length) return null
  return (
    <p className="renfo-prevu">
      <strong>Isolation :</strong> {renfo.map(direRenfo).join(' · ')}
    </p>
  )
}
