import { type CSSProperties, useId, useMemo, useState } from 'react'

import { api } from '../../../api/client'
import { Depliant } from '../../../commun/Depliant'
import { chargeSansUnite, nombre } from '../../../commun/format'
import { useDonnees } from '../../../commun/useDonnees'
import type { Point } from '../../../espaces/streetlifting/chronologie'
import { ExplicationMax } from '../../../espaces/streetlifting/ExplicationMax'
import { LectureGraphique } from '../../../espaces/streetlifting/LectureGraphique'
import { SuiviTechnique } from '../../../espaces/streetlifting/SuiviTechnique'
import { titreTechnique } from '../../../espaces/streetlifting/technique'
import { useTechnique } from '../../../espaces/streetlifting/useTechnique'
import { useAnalyse } from '../../../espaces/streetlifting/useAnalyse'
import { Corde } from '../pieces/Corde'
import { Pochoir } from '../pieces/Pochoir'
import { adoucir } from '../pieces/torons'
import styles from './Analyse.module.css'
import { lireRepere } from './lireRepere'
import { Planche } from './Planche'
import { objectifDe, type Repere, reperesDe } from './reperes'

/** L'unité écrite sur l'axe : le lest et la barre se comptent en kilos ; l'effort sur 10 est déjà dans le titre. */
const UNITE_AXE = { 'kg de lest': 'kg', 'kg à la barre': 'kg', RPE: '' } as Readonly<Record<string, string>>

/**
 * L'analyse, peinte sur la coque : la question et sa réponse, la mesure en cordage dessous, et le grand
 * chiffre que lit le fil à plomb ; le détail de la séance et le calcul du max se déplient. Les autres grandeurs
 * attendent sur la ligne de flottaison.
 */
export function AnalyseLarge() {
  const a = useAnalyse()
  const { definition, points, externe, unite, metrique, evolution, dernier } = a
  // Le cap n'est qu'un repère de plus : s'il ne se lit pas, la courbe reste entière.
  const [objectifs] = useDonnees(async () => (await api.GET('/api/objectifs')).data ?? [], [])
  const estimation = metrique === 'e1rm_lest_kg'
  const objectif = estimation && objectifs.etat === 'pret' ? objectifDe(objectifs.valeur, a.exerciceId) : null

  // Le hook refait ses listes à chaque rendu : on ne redessine que si leur contenu change.
  const brut = evolution.etat === 'pret' ? evolution.valeur : null
  const empreinte = JSON.stringify([points, a.marquees, a.bandes])
  const vues = useMemo(
    () => ({
      reperes: reperesDe(points, brut ?? [], metrique, a.periode === 'seance', objectif),
      periodes: a.marquees,
      bandes: a.bandes,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [empreinte, brut, metrique, a.periode, objectif],
  )
  const { reperes } = vues

  // La lecture : ce que la souris survole, sinon ce qu'on a fixé d'un clic, sinon la valeur actuelle.
  const [survol, setSurvol] = useState<string | null>(null)
  const [fixe, setFixe] = useState<{ cle: string; vue: string } | null>(null)
  const epingle = fixe?.vue === a.cle ? fixe.cle : null
  const trouver = (cle: string | null) => reperes.find((r) => r.cle === cle)
  const mesures = reperes.filter((r) => r.genre === 'point')
  const repos: Repere | undefined =
    (estimation && dernier && mesures.findLast((r) => r.date <= dernier.date)) || mesures.at(-1)
  const lu = trouver(survol) ?? trouver(epingle) ?? repos
  const lecture = lu ? lireRepere(lu, { definition, externe, objectif, seances: brut ?? [] }) : null
  const texteLu = lecture
    ? [
        lecture.quand,
        ...(lecture.valeur === null ? [] : [`${lecture.ecrire(lecture.valeur)} ${lecture.unite}`.trim()]),
        lecture.quoi,
        ...lecture.details,
      ].join(', ')
    : ''

  const suivi = useTechnique(a.exerciceId)
  const [explique, setExplique] = useState<'max' | 'technique' | null>(null)
  const basculer = (quoi: 'max' | 'technique') => setExplique((o) => (o === quoi ? null : quoi))
  const panneau = useId()
  const vide = evolution.etat === 'pret' && points.length === 0
  const nom = a.exercices.etat === 'pret' ? a.exercices.valeur.find((e) => e.id === a.exerciceId)?.nom : null
  const ouvert = explique === 'technique' ? (suivi ? explique : null) : estimation && !vide ? explique : null

  return (
    <section className={styles.page} data-explique={ouvert ? '' : undefined}>
      <header className={styles.tete}>
        <h2 className={styles.exercice} key={nom ?? ''}>
          <Pochoir texte={nom ?? ' '} approche={0.008} />
        </h2>
        <div className={styles.choix} role="radiogroup" aria-label="Exercice">
          {a.exercices.etat === 'pret' &&
            a.exercices.valeur.map((e) => (
              <button
                key={e.id}
                type="button"
                role="radio"
                aria-checked={e.id === a.exerciceId}
                onClick={() => a.choisirExercice(e.id)}
              >
                {e.nom}
              </button>
            ))}
        </div>
      </header>

      <div className={styles.lecture}>
        <div className={styles.lu}>
          <p className={styles.quand}>{lecture?.quand ?? ' '}</p>
          <p
            className={styles.geant}
            data-vide={vide || undefined}
            style={
              {
                '--signes':
                  lecture?.valeur == null
                    ? 4
                    : lecture.ecrire(lecture.valeur).length + (lecture.unite.length > 2 ? 2.6 : 0.6),
              } as CSSProperties
            }
          >
            {lecture?.valeur == null ? (
              <span>{vide ? (estimation ? 'Pas encore de max' : 'Aucune séance') : '—'}</span>
            ) : (
              <span>
                <Pochoir texte={lecture.ecrire(lecture.valeur)} approche={0.022} />
                {lecture.unite && <small> {lecture.unite}</small>}
              </span>
            )}
          </p>
          <p className={styles.quoi}>{lecture?.quoi ?? ''}</p>
        </div>
        {lecture && lecture.details.length > 0 && (
          <Depliant
            titre={
              lu?.genre === 'objectif' ? 'L’objectif' : a.periode === 'seance' ? 'La séance' : 'Le détail'
            }
          >
            <ul className={styles.details}>
              {lecture.details.map((d) => (
                <li key={d}>{d}</li>
              ))}
              <li>
                {definition.libelle}, {unite === 'RPE' ? 'effort sur 10' : `en ${unite}`}
              </li>
            </ul>
          </Depliant>
        )}
        {estimation && !vide && (
          <button
            type="button"
            className={styles.pourquoi}
            aria-expanded={ouvert === 'max'}
            aria-controls={panneau}
            onClick={() => basculer('max')}
          >
            <span>{ouvert === 'max' ? 'Fermer le calcul' : 'D’où vient ce max ?'}</span>
          </button>
        )}
        {suivi && (
          <button
            type="button"
            className={styles.pourquoi}
            aria-expanded={ouvert === 'technique'}
            aria-controls={panneau}
            onClick={() => basculer('technique')}
          >
            <span>{ouvert === 'technique' ? 'Fermer' : titreTechnique(suivi)}</span>
          </button>
        )}
      </div>

      <figure className={styles.trace}>
        <figcaption className={styles.question}>
          <LectureGraphique analyse={a} />
        </figcaption>
        <div className={styles.reglages}>
          <div className={styles.choix} role="radiogroup" aria-label="Période">
            {a.periodes.map((p) => (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={p.id === a.periode}
                onClick={() => a.choisirPeriode(p.id)}
              >
                {p.libelle}
              </button>
            ))}
          </div>
        </div>
        <div className={styles.dessin}>
          {evolution.etat !== 'chargement' && (
            <Planche
              cle={`${a.cle}-${empreinte.length}`}
              reperes={points.length > 0 ? reperes : []}
              lu={lu}
              epingle={epingle !== null}
              barres={a.barres}
              objectif={objectif}
              externe={externe}
              bandes={vues.bandes}
              periodes={vues.periodes}
              unite={UNITE_AXE[unite] ?? unite}
              libelle={definition.libelle}
              texteLu={texteLu}
              survoler={setSurvol}
              epingler={(cle) => setFixe(cle === null ? null : { cle, vue: a.cle })}
            />
          )}
          {evolution.etat === 'erreur' && <p className={styles.vide}>{evolution.message}</p>}
          {vide && (
            <div className={styles.vide}>
              <p>{a.vide}</p>
              {estimation && <ExplicationMax exerciceId={a.exerciceId} />}
            </div>
          )}
        </div>
      </figure>

      {ouvert && (
        <aside
          key={ouvert}
          className={styles.panneau}
          id={panneau}
          aria-label={ouvert === 'max' || !suivi ? 'D’où vient ton max estimé' : titreTechnique(suivi)}
        >
          {ouvert === 'max' ? (
            <ExplicationMax exerciceId={a.exerciceId} deplie />
          ) : (
            <SuiviTechnique suivi={suivi} />
          )}
        </aside>
      )}

      <ul
        className={styles.rail}
        aria-label="Grandeurs"
        style={{ '--rang': a.parMetrique.findIndex((m) => m.id === metrique) } as CSSProperties}
      >
        {a.parMetrique.map((m) => {
          const fin = m.id === 'e1rm_lest_kg' ? dernier : m.points.at(-1)
          const signe = m.unite === 'kg de lest'
          return (
            <li key={m.id}>
              <button type="button" aria-pressed={m.id === metrique} onClick={() => a.choisirMetrique(m.id)}>
                <span className={styles.nomMetrique}>{m.libelle}</span>
                <b>{fin ? (signe ? chargeSansUnite(fin.valeur, externe) : nombre(fin.valeur)) : '—'}</b>
                <Miniature points={m.points} barres={m.genre === 'cumul'} />
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function cordelette(forme: string) {
  const v = forme.split(',').map(Number)
  const [min, max] = [Math.min(...v), Math.max(...v)]
  const y = (x: number) => (max === min ? 24 : 40 - ((x - min) / (max - min)) * 32)
  return adoucir(
    v.map((x, i) => [6 + (i / Math.max(1, v.length - 1)) * 108, y(x)] as const),
    Math.max(5, Math.round(60 / v.length)),
  )
}

/** Une corde ne se retresse que si sa forme change : le fil à plomb redessine la page sans cesse. */
function Cordelette({ forme }: { forme: string }) {
  const trace = useMemo(() => cordelette(forme), [forme])
  return <Corde trace={trace} epaisseur={trace.length > 100 ? 4 : 6.5} derouler={false} />
}

/** La forme d'une grandeur, en petit : une cordelette, ou des charges si c'est un total. */
function Miniature({ points, barres }: { points: readonly Point[]; barres: boolean }) {
  // Au-delà, une miniature ne montre plus que du bruit : on garde les dernières.
  const valeurs = points.slice(-24).map((p) => p.valeur)
  const max = Math.max(1, ...valeurs)
  const pas = 120 / Math.max(3, valeurs.length)
  return (
    <svg className={styles.miniature} viewBox="0 0 120 48" aria-hidden="true">
      {barres ? (
        valeurs.map((v, i) => (
          <rect
            key={i}
            x={i * pas + pas * 0.14}
            width={pas * 0.72}
            y={46 - Math.max(v > 0 ? 3 : 1, (v / max) * 42)}
            height={Math.max(v > 0 ? 3 : 1, (v / max) * 42)}
            rx={1.5}
          />
        ))
      ) : valeurs.length > 1 ? (
        <Cordelette forme={valeurs.join()} />
      ) : (
        valeurs.length === 1 && <circle cx={60} cy={24} r={7} />
      )}
    </svg>
  )
}
