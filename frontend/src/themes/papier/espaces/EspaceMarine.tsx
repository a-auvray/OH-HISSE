import { EspaceMarineCommun } from '../../espacesCommuns'
import { Coque } from '../Coque'
import { ConditionsPapier } from '../marine/Conditions'

const vues = { Conditions: ConditionsPapier }

/** Marine en Papier. La page Conditions est à lui, les autres prennent ses couleurs. */
export const EspaceMarinePapier = () => <EspaceMarineCommun Coque={Coque} vues={vues} />
