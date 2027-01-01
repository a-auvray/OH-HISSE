import { EspaceObjectifsCommun } from '../../espacesCommuns'
import { Coque } from '../Coque'
import { ObjectifsPapier } from '../objectifs/Objectifs'

const vues = { Objectifs: ObjectifsPapier }

/** Objectifs en Papier. Des drisses qu'on hisse vers leur cible. */
export const EspaceObjectifsPapier = () => <EspaceObjectifsCommun Coque={Coque} vues={vues} />
