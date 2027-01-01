import { motion, useIsPresent } from 'motion/react'
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'

import type { Exercice, SeanceLue, SeancePrevue } from '../../../../api/types'
import { dateCourte, dateLongue, depuisIso, kg, nombre } from '../../../../commun/format'
import { ConfirmerSuppression } from '../../../../espaces/streetlifting/AgirSurSeance'
import { type DuCalendrier, type Issue, phraseDuJournal } from '../../../../espaces/streetlifting/changements'
import { EditeurPrevue } from '../../../../espaces/streetlifting/EditeurPrevue'
import { COULEURS } from '../../../../espaces/streetlifting/periodes'
import { TYPES_SEANCE } from '../../../../espaces/streetlifting/types'
import type { Proposition } from '../../../../espaces/streetlifting/useCalendrier'
import { useDecaler } from '../../../../espaces/streetlifting/useDecaler'
import { type Brouillon, usePeriode } from '../../../../espaces/streetlifting/usePeriode'
import { METHODES } from '../../../../espaces/streetlifting/modules'
import { useTheme } from '../../../contexte'
import { Marque } from '../../pieces/Marque'
import styles from './Fiche.module.css'
import { dansCombien, morceaux } from './mise'
import { chargeEnMots, lotsDe } from './series'

const majuscule = (texte: string) => texte.charAt(0).toUpperCase() + texte.slice(1)
const typographier = (texte: string) => texte.replaceAll("'", '’')

/**
 * La trappe qui s'ouvre sous une semaine : le mois reste visible au-dessus et au-dessous. Elle prend le
 * focus en s'ouvrant, pour que Tab mène droit à ses gestes.
 */
function Trappe({
  nom,
  fermer,
  focus = true,
  children,
}: {
  nom: string
  fermer: () => void
  focus?: boolean
  children: ReactNode
}) {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    if (focus) ref.current?.focus({ preventScroll: true })
  }, [focus])
  const presente = useIsPresent()
  const { animation } = useTheme()
  const ferme = animation === 'cinema' ? { clipPath: 'inset(0% 0% 100% 0%)' } : { opacity: 0 }
  const ouvert = animation === 'cinema' ? { clipPath: 'inset(0% 0% 0% 0%)' } : { opacity: 1 }
  return (
    <motion.section
      ref={ref}
      className={styles.fiche}
      aria-label={nom}
      tabIndex={-1}
      data-fiche
      inert={!presente}
      initial={animation === 'immobile' ? false : ferme}
      animate={ouvert}
      exit={{
        ...ferme,
        opacity: 0,
        transition: { duration: animation === 'immobile' ? 0 : 0.2, ease: 'easeOut' },
      }}
      transition={{ duration: animation === 'cinema' ? 0.5 : 0.2, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
      <button type="button" className={styles.croix} onClick={fermer} aria-label="Fermer la fiche">
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <path d="m5 5 10 10M15 5 5 15" />
        </svg>
      </button>
    </motion.section>
  )
}

const Titre = ({ titre }: { titre: string }) => (
  <h2 className={styles.titre}>
    {morceaux(titre).map((t, i) => (
      <span key={i}>{t} </span>
    ))}
  </h2>
)

interface PropsFiche {
  exercices: Exercice[]
  fermer: () => void
  suppression: Suppression
}

/** La demande en cours pour la séance ouverte, et de quoi y répondre. */
export interface Suppression {
  demandee: boolean
  demander: (oui: boolean) => void
  supprimer: () => Promise<Issue>
}

/** Les gestes de la fiche ; demander à supprimer pose la question à leur place. */
function Gestes({
  seance,
  suppression,
  children,
}: {
  seance: DuCalendrier
  suppression: Suppression
  children: ReactNode
}) {
  if (suppression.demandee)
    return (
      <div className={styles.gestes}>
        <ConfirmerSuppression
          seance={seance}
          className={styles.confirmer}
          boutons={{ oui: styles.principal, non: styles.bouton }}
          supprimer={suppression.supprimer}
          garder={() => suppression.demander(false)}
        />
      </div>
    )
  return (
    <div className={styles.gestes}>
      {children}
      <button
        type="button"
        className={styles.bouton}
        data-supprimer
        onClick={() => suppression.demander(true)}
      >
        Supprimer
      </button>
    </div>
  )
}

/** La séance faite : ce qui a été soulevé, comment, et ce que ça a travaillé. */
export function FicheFaite({
  seance,
  exercices,
  fermer,
  suppression,
  deplacer,
}: PropsFiche & { seance: SeanceLue; deplacer: () => void }) {
  const exercice = (id: number) => exercices.find((e) => e.id === id)
  const externe = (id: number) => exercice(id)?.charge_externe ?? false
  const titre = seance.titre ?? seance.nom ?? 'Séance'
  const type = seance.type_seance ?? 'volume'
  const impact = seance.impact ?? []
  const plus = Math.max(...impact.map((m) => m.series_equivalentes), 0.1)

  return (
    <Trappe nom={`Séance du ${dateLongue(seance.date)}`} fermer={fermer}>
      <div className={styles.dedans}>
        <div className={styles.colonne}>
          <div className={styles.texte}>
            <p className={styles.date}>{majuscule(dateLongue(seance.date))}</p>
            <Titre titre={titre} />
            <p className={styles.nature}>
              <Marque type={type} />
              <span>
                {TYPES_SEANCE[type]}
                {seance.nom && seance.nom !== seance.titre && `, ${seance.nom}`}
              </span>
            </p>
            {seance.programme && (
              <p className={styles.mot}>
                {seance.programme.automatique ? 'Reconnue' : 'Rattachée'} : {seance.programme.titre} du{' '}
                {seance.programme.date ? dateCourte(seance.programme.date) : '?'}, {seance.programme.bloc}
              </p>
            )}
          </div>
          <Gestes seance={seance} suppression={suppression}>
            <Link className={styles.principal} to={`/streetlifting/saisie/${seance.id}`}>
              Modifier
            </Link>
            <button type="button" className={styles.bouton} onClick={deplacer}>
              Déplacer
            </button>
          </Gestes>
        </div>

        <div className={styles.texte}>
          <ul className={styles.lignes} aria-label="Séries">
            {lotsDe(seance.series, externe).map((l) => (
              <li key={l.cle}>
                <span className={styles.exercice}>
                  <span className={l.nomme ? undefined : 'sr-only'}>
                    {exercice(l.exercice_id)?.nom ?? '?'}
                  </span>
                  {l.nature && <small> {l.nature}</small>}
                </span>
                <b>
                  {l.fois} <em>{chargeEnMots(l.kg, externe(l.exercice_id))}</em>
                </b>
                <span className={styles.precision}>
                  {l.echec && <strong className={styles.echec}>échec{l.details.length > 0 && ', '}</strong>}
                  {l.details.join(', ')}
                </span>
              </li>
            ))}
          </ul>
          {seance.renfo.length > 0 && (
            <p className={styles.mot}>
              Renfo :{' '}
              {seance.renfo
                .map(
                  (r) =>
                    `${(exercice(r.exercice_id)?.nom ?? '?').toLowerCase()}, ${r.series} série${r.series > 1 ? 's' : ''}`,
                )
                .join(' ; ')}
            </p>
          )}
          {seance.note?.trim() && <p className={styles.mot}>« {seance.note.trim()} »</p>}
        </div>

        <div className={styles.texte}>
          {(seance.ressenti || seance.poids_du_corps_kg || seance.records.length > 0) && (
            <dl className={styles.valeurs}>
              {seance.ressenti && (
                <div>
                  <dt>ressenti</dt>
                  <dd>{seance.ressenti}/10</dd>
                </div>
              )}
              {seance.poids_du_corps_kg && (
                <div>
                  <dt>ton poids</dt>
                  <dd>{kg(seance.poids_du_corps_kg, 1)}</dd>
                </div>
              )}
              {seance.records.map((r) => (
                <div key={r.exercice_id}>
                  <dt>
                    max estimé,{' '}
                    {(exercice(r.exercice_id)?.nom ?? '?').replace(/\s+lestée?s?$/iu, '').toLowerCase()}
                  </dt>
                  <dd>{chargeEnMots(r.e1rm_lest_kg, r.charge_externe ?? false)}</dd>
                </div>
              ))}
            </dl>
          )}
          {impact.length > 0 && (
            <ul
              className={styles.muscles}
              aria-label="Muscles sollicités, en séries équivalentes"
              style={{ '--rangs': Math.ceil(impact.length / 2) } as CSSProperties}
            >
              {impact.map((m) => (
                <li key={m.code} style={{ '--part': m.series_equivalentes / plus } as CSSProperties}>
                  <span>{m.nom}</span>
                  <b>{nombre(Math.round(m.series_equivalentes * 10) / 10)}</b>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Trappe>
  )
}

/** La séance à venir, à rattraper ou abandonnée : ce qu'il y a à faire, et quand. */
export function FichePrevue({
  prevue,
  proposition,
  libres,
  exercices,
  aEcrire,
  fait,
  modifiee,
  fermer,
  suppression,
}: PropsFiche & {
  prevue: SeancePrevue
  /** S'ouvre sur ses exercices à changer, au lieu de les lire. */
  aEcrire: boolean
  modifiee: (phrase: string) => void
  proposition: Proposition | null
  /** Les prochains jours sans séance. */
  libres: string[]
  fait: (phrase: string) => void
}) {
  const naviguer = useNavigate()
  const d = useDecaler({ seance: prevue, proposition, fait })
  const exercice = (id: number) => exercices.find((e) => e.id === id)
  const externe = (id: number) => exercice(id)?.charge_externe ?? false
  const statut = prevue.statut ?? 'prevue'
  const [ecrit, setEcrit] = useState(aEcrire)
  const editable = ecrit && exercices.length > 0
  const quand = {
    prevue: dansCombien(d.jour, prevue.date),
    a_rattraper: 'à rattraper',
    abandonnee: 'abandonnée',
  }

  return (
    <Trappe nom={`Séance prévue : ${prevue.titre}`} fermer={fermer}>
      <div className={styles.dedans}>
        <div className={styles.colonne}>
          <div className={styles.texte}>
            <p className={styles.date}>
              {majuscule(dateLongue(prevue.date))}
              {prevue.date_fin && prevue.date_fin !== prevue.date ? ` au ${dateLongue(prevue.date_fin)}` : ''}
              , <span data-etat={statut}>{quand[statut]}</span>
            </p>
            <Titre titre={prevue.titre} />
            <p className={styles.nature}>
              <Marque type={prevue.type_seance} />
              <span>
                {TYPES_SEANCE[prevue.type_seance]}, {prevue.bloc_nom}
              </span>
            </p>
            {d.journal.length > 0 ? (
              <ul className={styles.journal} aria-label="Changements de cette séance">
                {d.journal.map((c) => (
                  <li key={c.fait_le} data-annule={c.annule || undefined}>
                    {phraseDuJournal(c)}
                  </li>
                ))}
              </ul>
            ) : (
              prevue.prevue_le && (
                <p className={styles.mot}>Prévue d’abord le {dateCourte(prevue.prevue_le)}</p>
              )
            )}
          </div>
          {!editable && (
            <Gestes seance={prevue} suppression={suppression}>
              <button
                type="button"
                className={styles.principal}
                onClick={() => naviguer('/streetlifting/saisie', { state: { prevue } })}
              >
                Saisir la séance
              </button>
              <button type="button" className={styles.bouton} onClick={() => setEcrit(true)}>
                Modifier
              </button>
            </Gestes>
          )}
        </div>

        {editable ? (
          <EditeurPrevue
            prevue={prevue}
            exercices={exercices}
            habit={{
              formulaire: styles.editeur,
              lignes: styles.lignesEditeur,
              champ: styles.champ,
              bouton: styles.bouton,
              principal: styles.principal,
              mot: styles.mot,
              erreur: styles.erreur,
              gestes: styles.rang,
            }}
            fait={modifiee}
            fermer={() => setEcrit(false)}
          />
        ) : (
          <>
            <div className={styles.texte}>
              {(prevue.echauffement ?? []).length > 0 && (
                <p className={styles.montee}>
                  <b>Échauffement</b>{' '}
                  {(prevue.echauffement ?? [])
                    .map(
                      (p) =>
                        `${p.series > 1 ? `${p.series}×` : ''}${p.reps} ${p.charge_kg == null ? 'au ressenti' : `à ${chargeEnMots(p.charge_kg, p.charge_externe ?? false)}`}`,
                    )
                    .join(', ')}
                </p>
              )}
              <ul className={styles.lignes} aria-label="Au programme">
                {prevue.exercices.map((e, i) => (
                  <li key={i}>
                    <span className={styles.exercice}>{exercice(e.exercice_id)?.nom ?? '?'}</span>
                    <b>
                      {e.series}×{e.reps} <em>{chargeEnMots(e.charge_kg, externe(e.exercice_id))}</em>
                    </b>
                    <span className={styles.precision}>
                      {[
                        METHODES.find((m) => m.valeur === e.methode)?.nom.toLowerCase(),
                        e.charge_ecrite_kg != null &&
                          `écrit ${chargeEnMots(e.charge_ecrite_kg, externe(e.exercice_id))}`,
                        e.rpe_cible != null && `effort visé ${nombre(e.rpe_cible)}`,
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </span>
                  </li>
                ))}
              </ul>
              {(prevue.renfo ?? []).length > 0 && (
                <p className={styles.mot}>
                  Renfo :{' '}
                  {(prevue.renfo ?? [])
                    .map((r) => `${r.exercice.toLowerCase()}, ${r.series} série${r.series > 1 ? 's' : ''}`)
                    .join(' ; ')}
                </p>
              )}
              {prevue.consigne && (
                <p className={styles.mot}>
                  {prevue.modifiee && 'Le programme disait : '}
                  {typographier(prevue.consigne)}
                </p>
              )}
              {(prevue.adaptations ?? []).map((raison) => (
                <p key={raison} className={styles.mot}>
                  {typographier(raison)}
                </p>
              ))}
            </div>

            <div className={styles.colonne}>
              <Deplacement d={d} libres={libres} />
            </div>
          </>
        )}
      </div>
    </Trappe>
  )
}

/** « Demain », « Mardi 29 » */
function nomDuJour(jour: string, iso: string): string {
  const quand = dansCombien(jour, iso)
  if (quand === 'aujourd’hui' || quand === 'demain') return majuscule(quand)
  return majuscule(depuisIso(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric' }))
}

/**
 * Décaler ou abandonner. Un jour libre se choisit d'un geste ; quand l'appli prévient, ce qu'elle dit prend
 * la place des jours, avec de quoi confirmer ou changer d'avis.
 */
function Deplacement({ d, libres }: { d: ReturnType<typeof useDecaler>; libres: string[] }) {
  const prevenu = d.avertissements.length > 0
  const alerte = useRef<HTMLDivElement>(null)
  // Une séance glissée puis refusée : la question vient d'apparaître, la réponse est sous les doigts.
  useEffect(() => {
    if (prevenu) alerte.current?.querySelector('button')?.focus({ preventScroll: true })
  }, [prevenu])

  return (
    <>
      <div className={styles.texte}>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            d.decaler()
          }}
        >
          <p className={styles.soustitre}>
            {prevenu ? majuscule(dateLongue(d.au)) : d.abandonnee ? 'La reprendre' : 'La décaler'}
          </p>
          {prevenu ? (
            <div ref={alerte} className={styles.alerte}>
              <ul role="alert">
                {d.avertissements.map((phrase) => (
                  <li key={phrase}>{typographier(phrase)}</li>
                ))}
              </ul>
              <div className={styles.rang}>
                <button type="submit" className={styles.bouton} data-fort disabled={d.enCours}>
                  {d.abandonnee ? 'Reprendre' : 'Décaler'} quand même
                </button>
                <button type="button" className={styles.bouton} onClick={() => d.choisir(d.au)}>
                  Choisir un autre jour
                </button>
              </div>
            </div>
          ) : (
            <>
              {libres.length > 0 && (
                <div className={styles.rang}>
                  {libres.map((iso) => (
                    <button
                      key={iso}
                      type="button"
                      className={styles.bouton}
                      disabled={d.enCours}
                      onClick={() => d.decalerAu(iso)}
                    >
                      {nomDuJour(d.jour, iso)}
                    </button>
                  ))}
                </div>
              )}
              <div className={styles.rang}>
                <input
                  className={styles.champ}
                  type="date"
                  aria-label={d.abandonnee ? 'La reprendre le' : 'Décaler au'}
                  required
                  min={d.jour}
                  value={d.au}
                  onChange={(e) => d.choisir(e.target.value)}
                />
                <button type="submit" className={styles.bouton} disabled={d.enCours || !d.aChanger}>
                  {d.abandonnee ? 'Reprendre' : 'Décaler'}
                </button>
              </div>
            </>
          )}
        </form>
        {d.erreur && (
          <p className={styles.erreur} role="alert">
            {typographier(d.erreur)}
          </p>
        )}
      </div>
      <div className={styles.gestes}>
        {!d.abandonnee && (
          <button
            type="button"
            className={styles.bouton}
            aria-label="Abandonner la séance"
            disabled={d.enCours}
            onClick={d.abandonner}
          >
            Abandonner
          </button>
        )}
        {d.annulable && (
          <button type="button" className={styles.bouton} disabled={d.enCours} onClick={d.annuler}>
            Annuler le dernier changement
          </button>
        )}
      </div>
    </>
  )
}

/** Nommer, dater, colorer ou effacer une période ; elle se voit changer sur le mois en même temps. */
export function FichePeriode({
  brouillon,
  montrer,
  fait,
  fermer,
}: {
  brouillon: Brouillon
  /** La période telle qu'elle est écrite ici, avant d'être enregistrée. */
  montrer: (p: Brouillon) => void
  fait: (phrase: string, effacee: boolean) => void
  fermer: () => void
}) {
  const p = usePeriode(brouillon, fait)
  const { libelle, debut, fin, couleur } = p
  useEffect(() => {
    if (debut && fin >= debut) montrer({ libelle, debut, fin, couleur })
  }, [montrer, libelle, debut, fin, couleur])
  const jours = p.quand.split(' · ')[1]

  return (
    <Trappe nom={p.titre} fermer={fermer} focus={false}>
      <form className={styles.dedans} onSubmit={p.enregistrer}>
        <div className={styles.colonne}>
          <label className={styles.nom}>
            Ce qui se passe
            <input
              className={styles.champ}
              value={libelle}
              onChange={(e) => p.setLibelle(e.target.value)}
              placeholder="Pologne : pas de salle"
              maxLength={120}
              required
              autoFocus
            />
          </label>
        </div>
        <div className={styles.colonne}>
          <div className={styles.dates}>
            <label>
              Premier jour
              <input
                className={styles.champ}
                type="date"
                required
                value={debut}
                onChange={(e) => p.setDebut(e.target.value)}
              />
            </label>
            <label>
              Dernier jour
              <input
                className={styles.champ}
                type="date"
                required
                min={debut}
                value={fin}
                onChange={(e) => p.setFin(e.target.value)}
              />
            </label>
            <p role="status">{fin >= debut ? (jours ?? '1 jour') : p.quand}</p>
          </div>
          {p.erreur && (
            <p className={styles.erreur} role="alert">
              {p.erreur}
            </p>
          )}
          <div className={styles.gestes}>
            <button type="submit" className={styles.principal} disabled={p.enCours || p.incomplete}>
              Enregistrer
            </button>
            <button type="button" className={styles.bouton} onClick={fermer}>
              Fermer
            </button>
            {!p.neuve && (
              <button
                type="button"
                className={styles.bouton}
                data-fort={p.aConfirmer || undefined}
                disabled={p.enCours}
                onClick={p.supprimer}
              >
                {p.aConfirmer ? 'Oui, supprimer la période' : 'Supprimer'}
              </button>
            )}
          </div>
        </div>
        <fieldset className={`${styles.texte} ${styles.pots}`}>
          <legend className={styles.soustitre}>Couleur</legend>
          <div>
            {COULEURS.map((c) => (
              <label key={c.id} data-couleur={c.id}>
                <input
                  type="radio"
                  name="couleur"
                  value={c.id}
                  checked={couleur === c.id}
                  onChange={() => p.setCouleur(c.id)}
                />
                <i aria-hidden="true" />
                {c.libelle}
              </label>
            ))}
          </div>
        </fieldset>
      </form>
    </Trappe>
  )
}
