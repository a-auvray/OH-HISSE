import { useState } from 'react'

import { api } from '../../api/client'
import { messageErreur } from '../../api/types'
import { aujourdhui } from '../../commun/format'
import { exiger, useDonnees } from '../../commun/useDonnees'
import {
  agreger,
  agregerNature,
  cumuler,
  type Metrique,
  type Nature,
  naturesFaites,
  type Periode,
  type Point,
} from './chronologie'
import { bandesDuGraphique, periodesEntre } from './periodes'
import { type DefinitionMetrique, METRIQUES, NATURES, PERIODES } from './metriques'

/**
 * Ce que l'analyse sait : l'exercice choisi, la grandeur, la période, et les
 * points qui en résultent. Commun à tous les thèmes, qui choisissent seulement
 * comment les dessiner.
 */
const QUATRE_SEMAINES = 28 * 24 * 3600 * 1000

function meilleurRecent<P extends { date: string; valeur: number }>(points: readonly P[]): P | undefined {
  const limite = Date.now() - QUATRE_SEMAINES
  const recents = points.filter((p) => new Date(p.date).getTime() > limite)
  return recents.length ? recents.reduce((m, p) => (p.valeur > m.valeur ? p : m)) : points.at(-1)
}

function remarque(definition: DefinitionMetrique, points: readonly Point[]): string | null {
  if (definition.genre === 'cumul') {
    const enCours = points.at(-1)?.enCours ? ` La dernière barre, plus claire, est encore en cours.` : ''
    return `Séries de travail seulement, sans les back-offs.${enCours}`
  }
  if (definition.genre === 'comparable' && points.length === 1 && points[0]?.seances === 1)
    return 'Une seule séance de ce type pour l’instant : rien à comparer encore.'
  return null
}

export function useAnalyse() {
  const [tous] = useDonnees(
    async () => exiger(await api.GET('/api/streetlifting/exercices'), (e) => messageErreur(e)),
    [],
  )
  // L'analyse ne porte que sur les exercices principaux. L'isolation et le squat ne comptent que pour la
  // récupération. Filtré ici, une seule fois, pour toutes les vues (thèmes et variantes).
  const exercices =
    tous.etat === 'pret'
      ? { ...tous, valeur: tous.valeur.filter((e) => (e.categorie ?? 'principal') === 'principal') }
      : tous
  const [choix, choisirExercice] = useState<number | null>(null)
  const [metrique, choisirMetrique] = useState<Metrique>('e1rm_lest_kg')
  const [periodeChoisie, choisirPeriode] = useState<Periode>('seance')
  const [natureChoisie, choisirNature] = useState<Nature | null>(null)

  const exerciceId = choix ?? (exercices.etat === 'pret' ? (exercices.valeur[0]?.id ?? null) : null)
  const [evolution] = useDonnees(
    async () =>
      exerciceId === null
        ? []
        : exiger(
            await api.GET('/api/streetlifting/evolution/{exercice_id}', {
              params: { path: { exercice_id: exerciceId } },
            }),
            (e) => messageErreur(e),
          ),
    [exerciceId],
  )

  // Si elles ne se lisent pas, les courbes restent utiles sans elles.
  const [periodesLues] = useDonnees(async () => (await api.GET('/api/streetlifting/periodes')).data ?? [], [])

  const brut = evolution.etat === 'pret' ? evolution.valeur : []
  const definition = METRIQUES.find((m) => m.id === metrique) ?? METRIQUES[0]!
  const cumul = definition.genre === 'cumul'
  const jour = aujourdhui()

  /** Les types de séance qu'une grandeur peut comparer, et celui qui est affiché. */
  function naturesDe(m: Metrique) {
    if (m !== 'charge_max_kg' && m !== 'rpe_moyen') return { natures: [], nature: null }
    const natures = naturesFaites(brut, m)
    const nature = natures.find((n) => n.id === natureChoisie)?.id ?? natures[0]?.id ?? null
    return { natures, nature }
  }

  function pointsDe({ id }: DefinitionMetrique): Point[] {
    if (id === 'e1rm_lest_kg') return agreger(brut, id, periodeChoisie)
    if (id === 'charge_max_kg' || id === 'rpe_moyen')
      return agregerNature(brut, id, periodeChoisie, naturesDe(id).nature)
    return cumuler(brut, id, periodeChoisie === 'mois' ? 'mois' : 'semaine', jour)
  }

  const points = pointsDe(definition)
  const { natures, nature } = naturesDe(metrique)
  const marquees =
    periodesLues.etat === 'pret' && points[0] ? periodesEntre(periodesLues.valeur, points[0].date, jour) : []
  // Développé couché et soulevé de terre : la charge est la barre seule, pas un lest.
  const externe =
    (exercices.etat === 'pret' && exercices.valeur.find((e) => e.id === exerciceId)?.charge_externe) || false
  const records = agreger(brut, 'e1rm_lest_kg', 'seance')
  const meilleur = records.reduce<(typeof records)[number] | undefined>(
    (m, p) => (!m || p.valeur > m.valeur ? p : m),
    undefined,
  )

  return {
    exercices,
    exerciceId,
    choisirExercice,
    metrique,
    choisirMetrique,
    /** Un total se lit par semaine ou par mois, jamais séance par séance. */
    periode: cumul && periodeChoisie === 'seance' ? ('semaine' as const) : periodeChoisie,
    periodes: cumul ? PERIODES.filter((p) => p.id !== 'seance') : PERIODES,
    choisirPeriode,
    natures: natures.map((n) => ({ ...n, libelle: NATURES[n.id] })),
    nature,
    choisirNature,
    // Sans la liste des exercices, rien n'a été demandé : attente ou panne, mais pas « aucune donnée ».
    evolution: exercices.etat === 'pret' ? evolution : exercices,
    definition,
    externe,
    unite: definition.unite === 'kg de lest' && externe ? 'kg à la barre' : definition.unite,
    /** Des barres pour un total, une courbe pour ce qui se suit dans le temps. */
    barres: cumul,
    points,
    /** Les périodes coloriées sur le calendrier, du premier point à aujourd'hui, et leur place sur le graphique. */
    marquees,
    bandes: bandesDuGraphique(marquees, points, cumul),
    /** Change quand le graphique doit se redessiner. */
    cle: `${exerciceId}-${metrique}-${periodeChoisie}-${nature}`,
    /** Ce qu'il faut savoir pour bien lire le graphique. */
    remarque: remarque(definition, points),
    vide:
      metrique === 'e1rm_lest_kg'
        ? `Pas encore de données pour ce choix. Le 1RM demande une série courte et dure, notée en RPE${externe ? '' : ' et une pesée'}.`
        : 'Pas encore de séance pour ce choix.',
    /** Une courbe par grandeur, pour pouvoir les comparer d'un coup d'œil. */
    parMetrique: METRIQUES.map((m) => ({ ...m, points: pointsDe(m) })),
    premier: records[0],
    // Le max « actuel » : le meilleur des quatre dernières semaines, comme pour les objectifs. Une séance
    // légère (poids de corps à RPE 6) ne fait donc pas « baisser » ton max.
    dernier: meilleurRecent(records),
    meilleur,
  }
}
