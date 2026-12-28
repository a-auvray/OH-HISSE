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

import { createElement, lazy, useState } from 'react'

import type { Theme } from '../types'
import { AccueilLarge } from './Accueil'
import { chargerEspaces, espacesPrets } from './depart'
import { CielAuChoix } from './monde/CielAuChoix'
import { monde } from './monde/monde'
import { SceneLarge } from './Scene'

type Page =
  'EspaceStreetliftingLarge' | 'EspaceVieCouranteLarge' | 'EspaceMarineLarge' | 'EspaceObjectifsLarge'

/**
 * Un espace, monté dans l'instant si son code est déjà là : une page qui passerait par une attente, même
 * déjà chargée, arriverait 300 ms trop tard, en plein voyage.
 */
function espace(nom: Page) {
  const Attendue = lazy(() => chargerEspaces().then((m) => ({ default: m[nom] })))
  return function EspaceLarge() {
    const [Vue] = useState(() => espacesPrets()?.[nom] ?? Attendue)
    return createElement(Vue)
  }
}

const theme: Theme = {
  Accueil: AccueilLarge,
  Espaces: {
    streetlifting: espace('EspaceStreetliftingLarge'),
    'vie-courante': espace('EspaceVieCouranteLarge'),
    marine: espace('EspaceMarineLarge'),
    objectifs: espace('EspaceObjectifsLarge'),
  },
  Scene: SceneLarge,
  Coque: lazy(() => import('./Coque').then((m) => ({ default: m.Coque }))),
  Reglage: CielAuChoix,
  liberer: () => monde.liberer(),
}

export default theme
