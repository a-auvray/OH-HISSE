import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'

import { api } from '../../api/client'
import { type Exercice, messageErreur, type SeanceLue, type SeancePrevue } from '../../api/types'
import {
  aujourdhui,
  charge,
  chargeSansUnite,
  couleurRessenti,
  dateLongue,
  kg,
  nombre,
} from '../../commun/format'
import { exiger, useDonnees } from '../../commun/useDonnees'
import { blocDuJour, grilleDuMois, type PeriodeBloc, TYPES_BLOC } from './chronologie'
import styles from './Calendrier.module.css'
import { SeanceReconnue } from './ChoixProgramme'
import { MonteeEnCharge } from './MonteeEnCharge'
import { TYPES_SEANCE } from './types'
import ui from './ui.module.css'

const JOURS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']
const MOIS = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' })

/**
 * Les séances mois par mois : en plein ce qui est fait, en pointillé ce qui est programmé, une couleur par type.
 * Une séance programmée disparaît quand sa date est passée.
 */
export function Calendrier() {
  const [{ annee, mois }, setMois] = useState(() => {
    const d = new Date()
    return { annee: d.getFullYear(), mois: d.getMonth() }
  })
  const [filtre, setFiltre] = useState<number | null>(null)
  const [ouverte, setOuverte] = useState<SeanceLue | null>(null)
  const [prevueOuverte, setPrevueOuverte] = useState<SeancePrevue | null>(null)

  const grille = grilleDuMois(annee, mois)
  const debut = grille[0]?.[0] ?? ''
  const fin = grille.at(-1)?.at(-1) ?? ''
  const jour = aujourdhui()

  const [seances] = useDonnees(
    async () =>
      exiger(await api.GET('/api/streetlifting/seances', { params: { query: { debut, fin } } }), (e) =>
        messageErreur(e),
      ),
    [debut, fin],
  )
  const [blocs] = useDonnees(
    async () => exiger(await api.GET('/api/streetlifting/blocs'), (e) => messageErreur(e)),
    [],
  )
  const [planning] = useDonnees(
    async () =>
      exiger(await api.GET('/api/streetlifting/planning', { params: { query: { debut, fin } } }), (e) =>
        messageErreur(e),
      ),
    [debut, fin],
  )
  const [exercices] = useDonnees(
    async () => exiger(await api.GET('/api/streetlifting/exercices'), (e) => messageErreur(e)),
    [],
  )

  const deplacer = (delta: number) => {
    const d = new Date(annee, mois + delta, 1)
    setMois({ annee: d.getFullYear(), mois: d.getMonth() })
  }

  const listeBlocs: PeriodeBloc[] = blocs.etat === 'pret' ? blocs.valeur : []
  const listeExercices: Exercice[] = exercices.etat === 'pret' ? exercices.valeur : []
  const parJour = new Map<string, SeanceLue[]>()
  if (seances.etat === 'pret') {
    for (const s of seances.valeur) {
      if (filtre !== null && !s.series.some((x) => x.exercice_id === filtre)) continue
      parJour.set(s.date, [...(parJour.get(s.date) ?? []), s])
    }
  }
  const prevuesParJour = new Map<string, SeancePrevue[]>()
  if (planning.etat === 'pret') {
    for (const p of planning.valeur) {
      if (filtre !== null && !p.exercices.some((x) => x.exercice_id === filtre)) continue
      prevuesParJour.set(p.date, [...(prevuesParJour.get(p.date) ?? []), p])
    }
  }

  return (
    <section className={styles.calendrier}>
      <header className={styles.entete}>
        <h1 className={`${ui.titre} ${styles.mois}`}>{MOIS.format(new Date(annee, mois, 1))}</h1>
        <div className={styles.commandes}>
          <button
            type="button"
            className={ui.bouton}
            onClick={() => deplacer(-1)}
            aria-label="Mois précédent"
          >
            ←
          </button>
          <button
            type="button"
            className={ui.bouton}
            onClick={() => setMois({ annee: new Date().getFullYear(), mois: new Date().getMonth() })}
          >
            Aujourd’hui
          </button>
          <button type="button" className={ui.bouton} onClick={() => deplacer(1)} aria-label="Mois suivant">
            →
          </button>
          <select
            className={ui.champ}
            aria-label="Filtrer par exercice"
            value={filtre ?? ''}
            onChange={(e) => setFiltre(e.target.value ? Number(e.target.value) : null)}
          >
            <option value="">Tous les exercices</option>
            {listeExercices.map((e) => (
              <option key={e.id} value={e.id}>
                {e.nom}
              </option>
            ))}
          </select>
        </div>
      </header>

      {seances.etat === 'erreur' && <p className={ui.erreur}>{seances.message}</p>}
      {planning.etat === 'erreur' && <p className={ui.erreur}>{planning.message}</p>}

      <div className={styles.grille} role="grid" aria-label="Séances du mois">
        {JOURS.map((j) => (
          <div key={j} className={styles.jourSemaine} role="columnheader">
            {j}
          </div>
        ))}
        {grille.flat().map((iso) => {
          const bloc = blocDuJour(listeBlocs, iso, jour)
          const duMois = Number(iso.slice(5, 7)) === mois + 1
          return (
            <div
              key={iso}
              role="gridcell"
              className={styles.case}
              data-hors-mois={!duMois || undefined}
              data-aujourdhui={iso === jour || undefined}
              title={bloc ? `${TYPES_BLOC[bloc.type]} — ${bloc.nom}` : undefined}
            >
              <span className={styles.numero}>{Number(iso.slice(8))}</span>
              {(parJour.get(iso) ?? []).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className={styles.seance}
                  data-type={s.type_seance}
                  data-etat="faite"
                  title={`${TYPES_SEANCE[s.type_seance ?? 'volume']} · faite`}
                  onClick={() => setOuverte(s)}
                >
                  <span className={styles.nomSeance}>{s.titre ?? s.nom ?? 'Séance'}</span>
                  <span className="sr-only">, {TYPES_SEANCE[s.type_seance ?? 'volume']}, faite</span>
                </button>
              ))}
              {(prevuesParJour.get(iso) ?? []).map((p) => (
                <button
                  key={`${p.bloc_id}-${p.rang_modele}`}
                  type="button"
                  className={styles.seance}
                  data-type={p.type_seance}
                  data-etat="prevue"
                  title={`${TYPES_SEANCE[p.type_seance]} · prévue`}
                  onClick={() => setPrevueOuverte(p)}
                >
                  <span className={styles.nomSeance}>{p.titre}</span>
                  <span className="sr-only">, {TYPES_SEANCE[p.type_seance]}, prévue</span>
                </button>
              ))}
            </div>
          )
        })}
      </div>

      <ul className={styles.legende} aria-label="Légende">
        {Object.entries(TYPES_SEANCE).map(([type, libelle]) => (
          <li key={type} data-type={type}>
            {libelle}
          </li>
        ))}
        <li data-etat="faite">Faite (plein)</li>
        <li data-etat="prevue">Prévue (pointillé)</li>
      </ul>

      <AnimatePresence>
        {ouverte && <Detail seance={ouverte} exercices={listeExercices} fermer={() => setOuverte(null)} />}
        {prevueOuverte && (
          <DetailPrevue
            prevue={prevueOuverte}
            exercices={listeExercices}
            fermer={() => setPrevueOuverte(null)}
          />
        )}
      </AnimatePresence>
    </section>
  )
}

/** Panneau latéral : la séance réalisée, série par série. */
function Detail({
  seance,
  exercices,
  fermer,
}: {
  seance: SeanceLue
  exercices: Exercice[]
  fermer: () => void
}) {
  useEffect(() => {
    const touche = (e: KeyboardEvent) => e.key === 'Escape' && fermer()
    window.addEventListener('keydown', touche)
    return () => window.removeEventListener('keydown', touche)
  }, [fermer])

  const nom = (id: number) => exercices.find((e) => e.id === id)?.nom ?? '?'
  const externe = (id: number) => exercices.find((e) => e.id === id)?.charge_externe ?? false
  const groupes: { exercice_id: number; montee: boolean; series: SeanceLue['series'] }[] = []
  for (const s of seance.series) {
    const dernier = groupes.at(-1)
    const montee = s.type_serie === 'montee'
    if (dernier?.exercice_id === s.exercice_id && dernier.montee === montee) dernier.series.push(s)
    else groupes.push({ exercice_id: s.exercice_id, montee, series: [s] })
  }

  return (
    <>
      <motion.div
        className={styles.voile}
        onClick={fermer}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
      />
      <motion.aside
        className={`${ui.carte} ${styles.detail}`}
        role="dialog"
        aria-modal="true"
        aria-label={`Séance du ${dateLongue(seance.date)}`}
        initial={{ x: '105%' }}
        animate={{ x: 0 }}
        exit={{ x: '105%' }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      >
        <p className={ui.etiquette}>{dateLongue(seance.date)}</p>
        <h2 className={ui.titre}>{seance.titre ?? seance.nom ?? 'Séance'}</h2>
        <p className={styles.type} data-type={seance.type_seance}>
          {TYPES_SEANCE[seance.type_seance ?? 'volume']}
          {seance.nom && seance.nom !== seance.titre ? ` · ${seance.nom}` : ''}
        </p>
        <p className={styles.meta}>
          {seance.ressenti && (
            <span className={styles.ressenti} data-couleur={couleurRessenti(seance.ressenti)}>
              Ressenti {seance.ressenti}/10
            </span>
          )}
          {seance.poids_du_corps_kg && <span>Poids du corps {kg(seance.poids_du_corps_kg, 1)}</span>}
        </p>

        <SeanceReconnue programme={seance.programme} />

        {seance.records.length > 0 && (
          <ul className={styles.records}>
            {seance.records.map((r) => (
              <li key={r.exercice_id}>
                <span className={ui.etiquette}>1RM · {nom(r.exercice_id)}</span>
                <span className={ui.chiffre}>{chargeSansUnite(r.e1rm_lest_kg, r.charge_externe)}</span>
              </li>
            ))}
          </ul>
        )}

        {groupes.map((g, i) => (
          <div key={i} className={styles.groupe}>
            <h3>
              {nom(g.exercice_id)}
              {g.montee && ' · échauffement'}
              {!g.montee && g.series[0]?.module === 'test' && ' · tentative'}
            </h3>
            <ol>
              {g.series.map((s) => (
                <li key={s.id} data-echec={s.echec || undefined}>
                  <span>
                    {s.reps} × {charge(s.lest_kg ?? 0, externe(g.exercice_id))}
                  </span>
                  <span>{s.rpe ? `RPE ${nombre(s.rpe)}` : '—'}</span>
                  {s.echec && <span className={styles.echec}>échec</span>}
                  {s.methode === 'cluster' && (s.prises ?? s.prise) && (
                    <span className={styles.prises}>
                      {(s.prises ?? Array.from({ length: s.reps }, () => s.prise))
                        .map((p) => p ?? 'non précisée')
                        .join(' · ')}
                    </span>
                  )}
                  {s.reps_prevues !== null && s.reps_prevues !== undefined && (
                    <span className={styles.prevu}>
                      prévu {s.reps_prevues} ×{' '}
                      {s.lest_prevu_kg === null ? '?' : charge(s.lest_prevu_kg ?? 0, externe(g.exercice_id))}
                    </span>
                  )}
                </li>
              ))}
            </ol>
          </div>
        ))}

        {seance.note && <p className={styles.note}>« {seance.note} »</p>}

        <div className={styles.actions}>
          <Link className={ui.principal} to={`/streetlifting/saisie/${seance.id}`}>
            Modifier
          </Link>
          <button type="button" className={ui.bouton} onClick={fermer}>
            Fermer
          </button>
        </div>
      </motion.aside>
    </>
  )
}

/** Panneau latéral d'une séance programmée : ce qui est prévu, et de quoi la faire. */
function DetailPrevue({
  prevue,
  exercices,
  fermer,
}: {
  prevue: SeancePrevue
  exercices: Exercice[]
  fermer: () => void
}) {
  const naviguer = useNavigate()
  useEffect(() => {
    const touche = (e: KeyboardEvent) => e.key === 'Escape' && fermer()
    window.addEventListener('keydown', touche)
    return () => window.removeEventListener('keydown', touche)
  }, [fermer])

  const exercice = (id: number) => exercices.find((e) => e.id === id)

  return (
    <>
      <motion.div
        className={styles.voile}
        onClick={fermer}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
      />
      <motion.aside
        className={`${ui.carte} ${styles.detail}`}
        role="dialog"
        aria-modal="true"
        aria-label={`Séance prévue : ${prevue.titre}`}
        initial={{ x: '105%' }}
        animate={{ x: 0 }}
        exit={{ x: '105%' }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      >
        <p className={ui.etiquette}>
          Prévue · {dateLongue(prevue.date)}
          {prevue.date_fin && prevue.date_fin !== prevue.date ? ` au ${dateLongue(prevue.date_fin)}` : ''}
        </p>
        <h2 className={ui.titre}>{prevue.titre}</h2>
        <p className={styles.type} data-type={prevue.type_seance}>
          {TYPES_SEANCE[prevue.type_seance]} · {prevue.bloc_nom}
        </p>
        {prevue.consigne && <p className={styles.note}>{prevue.consigne}</p>}
        {(prevue.adaptations ?? []).map((raison) => (
          <p key={raison} className={styles.adaptation}>
            {raison}
          </p>
        ))}
        <MonteeEnCharge paliers={prevue.echauffement} />
        <ul className={styles.programme}>
          {prevue.exercices.map((e, i) => (
            <li key={i}>
              <span className={ui.etiquette}>{exercice(e.exercice_id)?.nom}</span>
              <span>
                {e.series} × {e.reps}
                {e.charge_kg != null && ` · ${charge(e.charge_kg, exercice(e.exercice_id)?.charge_externe)}`}
                {e.rpe_cible != null && ` · RPE ${nombre(e.rpe_cible)}`}
                {e.charge_ecrite_kg != null && (
                  <span className={styles.ecrite}>
                    {' '}
                    (écrit : {charge(e.charge_ecrite_kg, exercice(e.exercice_id)?.charge_externe)})
                  </span>
                )}
              </span>
            </li>
          ))}
          {(prevue.renfo ?? []).map((r) => (
            <li key={r.exercice_id}>
              <span className={ui.etiquette}>{r.exercice}</span>
              <span>{r.series} séries</span>
            </li>
          ))}
        </ul>
        <div className={styles.actions}>
          <button
            type="button"
            className={ui.principal}
            onClick={() => naviguer('/streetlifting/saisie', { state: { prevue } })}
          >
            Faire cette séance
          </button>
          <button type="button" className={ui.bouton} onClick={fermer}>
            Fermer
          </button>
        </div>
      </motion.aside>
    </>
  )
}
