import type { SeanceDuJour } from '../../api/types'
import { charge } from '../../commun/format'

/** La montée en charge d'un test 1RM : un échauffement, présenté à part de la tentative. */
export function MonteeEnCharge({ paliers }: { paliers: SeanceDuJour['echauffement'] }) {
  if (!paliers?.length) return null
  return (
    <p className="montee-prevue">
      <strong>Échauffement, montée en charge :</strong>{' '}
      {paliers
        .map(
          (p) =>
            `${p.series > 1 ? `${p.series} × ` : ''}${p.reps} × ` +
            (p.charge_kg == null ? 'au ressenti' : charge(p.charge_kg, p.charge_externe)),
        )
        .join(' · ')}
      . Ne compte pas dans ton max. Ensuite, la tentative.
    </p>
  )
}
