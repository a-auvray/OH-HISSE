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

import { createElement, lazy, Suspense, useState } from 'react'

import { ESPACES } from '../../espaces/espaces'
import type { Theme } from '../types'
import { AccueilLarge } from './Accueil'
import { chargerEspaces, espacesPrets, preparer } from './depart'
import { CielAuChoix } from './monde/CielAuChoix'
import { monde } from './monde/monde'
import { SceneLarge } from './Scene'

/*
 * Ouvert directement sur une page : son code (et ce que lit la première page d'un espace) part tout de suite, et
 * le décor l'attend un peu (`pret`). Demandé après lui, il laissait le paysage seul, sans un mot, plusieurs
 * secondes quand l'ordinateur était occupé.
 */
const PATIENCE = 2000
const ouvert = globalThis.location?.pathname.replace(/\/+$/, '')
const direct = ESPACES.find((e) => ouvert === e.chemin || ouvert?.startsWith(`${e.chemin}/`))
if (direct && direct.chemin === ouvert) preparer(direct.id)

/** Tenue quand le thème peut paraître avec sa page déjà là. */
export const pret: Promise<unknown> = direct
  ? Promise.race([chargerEspaces().catch(() => undefined), new Promise((fin) => setTimeout(fin, PATIENCE))])
  : Promise.resolve()

type Page =
  'EspaceStreetliftingLarge' | 'EspaceVieCouranteLarge' | 'EspaceMarineLarge' | 'EspaceObjectifsLarge'

/** Si le code tarde quand même, la page le dit : jamais un paysage muet. */
const Attente = () =>
  createElement('p', { className: 'large-attente', 'data-encre': 'clair', role: 'status' }, 'Un instant…')

/**
 * Un espace, monté dans l'instant si son code est déjà là : une page qui passerait par une attente, même
 * déjà chargée, arriverait 300 ms trop tard, en plein voyage.
 */
function espace(nom: Page) {
  const Attendue = lazy(() => chargerEspaces().then((m) => ({ default: m[nom] })))
  return function EspaceLarge() {
    const [Vue] = useState(() => espacesPrets()?.[nom] ?? Attendue)
    return createElement(Suspense, { fallback: createElement(Attente) }, createElement(Vue))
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
