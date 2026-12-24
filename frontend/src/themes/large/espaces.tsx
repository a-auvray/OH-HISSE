import {
  EspaceMarineCommun,
  EspaceObjectifsCommun,
  EspaceStreetliftingCommun,
  EspaceVieCouranteCommun,
} from '../espacesCommuns'
import { Coque } from './Coque'

/** Les quatre espaces du Large : les pages communes et les siennes, dans sa coque. */
export const EspaceStreetliftingLarge = () => <EspaceStreetliftingCommun Coque={Coque} />
export const EspaceVieCouranteLarge = () => <EspaceVieCouranteCommun Coque={Coque} />
export const EspaceMarineLarge = () => <EspaceMarineCommun Coque={Coque} />
export const EspaceObjectifsLarge = () => <EspaceObjectifsCommun Coque={Coque} />
