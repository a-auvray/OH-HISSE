/*
 * Thème « Le large » : l'appli est une côte vivante, celle d'Ouistreham, peinte
 * à l'heure, au ciel et à la mer du moment. L'accueil est sur l'horizon ; on
 * monte dans les nuages (Vie courante), on plonge (Objectifs), on prend le
 * large (Marine), on accoste le trois-mâts (Streetlifting). Un seul monde,
 * une caméra : on voyage, on ne change pas de page.
 */
import '@fontsource-variable/bricolage-grotesque/standard.css'
import '@fontsource-variable/geist'
import './large.css'
import './hors-espace/hors-espace.css'

import { lazy } from 'react'

import type { Theme } from '../types'
import { AccueilLarge } from './Accueil'
import { monde } from './monde/monde'
import { SceneLarge } from './Scene'

const theme: Theme = {
  Accueil: AccueilLarge,
  Espaces: {
    streetlifting: lazy(() => import('./espaces').then((m) => ({ default: m.EspaceStreetliftingLarge }))),
    'vie-courante': lazy(() => import('./espaces').then((m) => ({ default: m.EspaceVieCouranteLarge }))),
    marine: lazy(() => import('./espaces').then((m) => ({ default: m.EspaceMarineLarge }))),
    objectifs: lazy(() => import('./espaces').then((m) => ({ default: m.EspaceObjectifsLarge }))),
  },
  Scene: SceneLarge,
  Coque: lazy(() => import('./Coque').then((m) => ({ default: m.Coque }))),
  liberer: () => monde.liberer(),
}

export default theme
