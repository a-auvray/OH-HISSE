import { EspaceVieCouranteCommun } from '../../espacesCommuns'
import { Coque } from '../Coque'
import { AujourdhuiPapier } from '../vie-courante/Aujourdhui'

const vues = { Aujourdhui: AujourdhuiPapier }

/** Vie courante en Papier. « Aujourd'hui » est à lui ; sommeil et briefings prennent ses couleurs. */
export const EspaceVieCourantePapier = () => <EspaceVieCouranteCommun Coque={Coque} vues={vues} />
