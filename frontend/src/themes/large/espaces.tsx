import {
  EspaceMarineCommun,
  EspaceObjectifsCommun,
  EspaceStreetliftingCommun,
  EspaceVieCouranteCommun,
} from '../espacesCommuns'
import { Coque } from './Coque'
import { ConditionsLarge } from './marine/Conditions'
import { ObjectifsLarge } from './objectifs/Objectifs'
import { AnalyseLarge } from './streetlifting/Analyse'
import { SeanceDuJourLarge } from './streetlifting/SeanceDuJour'
import { AujourdhuiLarge } from './vie-courante/Aujourdhui'

/** Les quatre espaces du Large : les pages communes et les siennes, dans sa coque. */
const vuesStreetlifting = { SeanceDuJour: SeanceDuJourLarge, Analyse: AnalyseLarge }
export const EspaceStreetliftingLarge = () => (
  <EspaceStreetliftingCommun Coque={Coque} vues={vuesStreetlifting} />
)
const vuesVieCourante = { Aujourdhui: AujourdhuiLarge }
export const EspaceVieCouranteLarge = () => <EspaceVieCouranteCommun Coque={Coque} vues={vuesVieCourante} />
const vuesMarine = { Conditions: ConditionsLarge }
export const EspaceMarineLarge = () => <EspaceMarineCommun Coque={Coque} vues={vuesMarine} />
const vuesObjectifs = { Objectifs: ObjectifsLarge }
export const EspaceObjectifsLarge = () => <EspaceObjectifsCommun Coque={Coque} vues={vuesObjectifs} />
