import { Calendrier } from '../../../espaces/streetlifting/Calendrier'
import { Saisie } from '../../../espaces/streetlifting/Saisie'
import { EspaceStreetliftingCommun } from '../../espacesCommuns'
import { Coque } from '../Coque'
import { AnalysePapier } from '../streetlifting/Analyse'
import { SeanceDuJourPapier } from '../streetlifting/SeanceDuJour'

const vues = { Calendrier, SeanceDuJour: SeanceDuJourPapier, Analyse: AnalysePapier, Saisie }

/** Streetlifting en Papier. La séance du jour et l'analyse sont à lui ; calendrier et saisie gardent leur mise en page, à ses couleurs. */
export const EspaceStreetliftingPapier = () => <EspaceStreetliftingCommun Coque={Coque} vues={vues} />
