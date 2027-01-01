import type { SeanceDuJour } from '../../api/types'
import { echauffementParExercice } from './execution'

/** L'échauffement d'une séance, à part du travail. Pour un test, c'est la montée en charge avant la tentative. */
export function MonteeEnCharge({
  paliers,
  test = false,
}: {
  paliers: SeanceDuJour['echauffement']
  test?: boolean
}) {
  if (!paliers?.length) return null
  return (
    <p className="montee-prevue">
      <strong>{test ? 'Échauffement, montée en charge :' : 'Échauffement :'}</strong>{' '}
      {echauffementParExercice(paliers)
        .map((e) => `${e.nom} ${e.series.join(' ; ')}`)
        .join(' · ')}
      . Ne compte ni dans ton max ni dans ton volume.{test && ' Ensuite, la tentative.'}
    </p>
  )
}
