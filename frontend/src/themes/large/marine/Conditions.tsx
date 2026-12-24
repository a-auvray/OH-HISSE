import type { Conditions as Donnees } from '../../../api/types'
import { Conditions } from '../../../espaces/marine/Conditions'

export function ConditionsLarge({ conditions }: { conditions: Donnees; spotId: number | null }) {
  return <Conditions conditions={conditions} />
}
