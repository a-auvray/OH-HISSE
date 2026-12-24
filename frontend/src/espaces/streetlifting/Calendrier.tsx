import { AnimatePresence, motion } from 'motion/react'
import { type DragEvent, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'

import { api } from '../../api/client'
import { type Exercice, messageErreur, type SeanceLue, type SeancePrevue } from '../../api/types'
import {
  aujourdhui,
  charge,
  chargeSansUnite,
  couleurRessenti,
  dateCourte,
  dateLongue,
  depuisIso,
  kg,
  nombre,
} from '../../commun/format'
import { exiger, useDonnees } from '../../commun/useDonnees'
import { blocDuJour, grilleDuMois, type PeriodeBloc, TYPES_BLOC } from './chronologie'
import styles from './Calendrier.module.css'
import { ARattraper } from './ARattraper'
import { SeanceReconnue } from './ChoixProgramme'
import { Decaler } from './Decaler'
import { ListePeriodes } from './ListePeriodes'
import { changerSeance, type Reperee } from './changements'
import { MonteeEnCharge } from './MonteeEnCharge'
import { type Brouillon, PanneauPeriode } from './PanneauPeriode'
import { periodesDuJour, periodesEntre } from './periodes'
import { TYPES_SEANCE } from './types'
import ui from './ui.module.css'
import { useColoriage } from './useColoriage'

const JOURS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']
const ETATS = { prevue: 'prévue', a_rattraper: 'à rattraper', abandonnee: 'abandonnée' } as const
const TITRES_ETAT = { prevue: 'Prévue', a_rattraper: 'À rattraper', abandonnee: 'Abandonnée' } as const
const MOIS = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' })

/**
 * Les séances mois par mois : en plein ce qui est fait, en pointillé ce qui est programmé, une couleur par type.
 * Une séance programmée se glisse vers un autre jour ; si son jour passe sans elle, elle reste là, à rattraper.
 */
export function Calendrier() {
  const [{ annee, mois }, setMois] = useState(() => {
    const d = new Date()
    return { annee: d.getFullYear(), mois: d.getMonth() }
  })
  const [filtre, setFiltre] = useState<number | null>(null)
  const [ouverte, setOuverte] = useState<SeanceLue | null>(null)
  const [prevueOuverte, setPrevueOuverte] = useState<{
    prevue: SeancePrevue
    proposition?: { au: string; avertissements: string[]; erreur?: string }
  } | null>(null)
  const [glissee, setGlissee] = useState<SeancePrevue | null>(null)
  const [survol, setSurvol] = useState<string | null>(null)
  const [annonce, setAnnonce] = useState<{ phrase: string; seance: Reperee | null } | null>(null)

  const [periodeOuverte, setPeriodeOuverte] = useState<Brouillon | null>(null)
  const coloriage = useColoriage(setPeriodeOuverte)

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
  const [planning, rechargerPlanning] = useDonnees(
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

  const [periodes, rechargerPeriodes] = useDonnees(
    async () => exiger(await api.GET('/api/streetlifting/periodes'), (e) => messageErreur(e)),
    [],
  )
  const [retards, rechargerRetards] = useDonnees(
    async () => exiger(await api.GET('/api/streetlifting/a-rattraper'), (e) => messageErreur(e)),
    [],
  )

  /** Après un changement : tout relire, et le dire avec de quoi revenir en arrière. */
  const change = (phrase: string, seance: Reperee | null) => {
    setPrevueOuverte(null)
    setAnnonce({ phrase, seance })
    rechargerPlanning()
    rechargerRetards()
  }

  /** La séance glissée passe sur ce jour : l'accepter, sauf dans le passé. */
  function viser(e: DragEvent, iso: string) {
    if (!glissee || iso < jour) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    if (survol !== iso) setSurvol(iso)
  }

  async function poser(prevue: SeancePrevue, au: string) {
    setGlissee(null)
    setSurvol(null)
    if (au === prevue.date) return
    const issue = await changerSeance(prevue, { action: 'deplacer', au })
    if (issue.fait) change(`« ${prevue.titre} » est décalée au ${dateCourte(au)}`, prevue)
    else setPrevueOuverte({ prevue, proposition: { au, ...issue } })
  }

  async function annuler(seance: Reperee) {
    const issue = await changerSeance(seance, { action: 'annuler' })
    change(issue.fait ? `« ${seance.titre} » reprend sa place d’avant` : (issue.erreur ?? ''), null)
  }

  const deplacer = (delta: number) => {
    const d = new Date(annee, mois + delta, 1)
    setMois({ annee: d.getFullYear(), mois: d.getMonth() })
  }

  const listePeriodes = periodes.etat === 'pret' ? periodes.valeur : []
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
          <button
            type="button"
            className={ui.bouton}
            aria-pressed={coloriage.actif}
            onClick={coloriage.actif ? coloriage.arreter : coloriage.commencer}
          >
            {coloriage.actif ? 'Annuler' : 'Colorier une période'}
          </button>
        </div>
      </header>

      <p role="status" className={styles.consigne} data-vide={!coloriage.actif || undefined}>
        {coloriage.actif &&
          (coloriage.depart
            ? 'Choisis maintenant le dernier jour. Tu peux changer de mois.'
            : 'Glisse la souris du premier au dernier jour, ou touche le premier puis le dernier.')}
      </p>

      {seances.etat === 'erreur' && <p className={ui.erreur}>{seances.message}</p>}
      {planning.etat === 'erreur' && <p className={ui.erreur}>{planning.message}</p>}
      {periodes.etat === 'erreur' && <p className={ui.erreur}>{periodes.message}</p>}

      <ARattraper
        seances={retards.etat === 'pret' ? retards.valeur : []}
        fait={(phrase, seance) => change(phrase, seance)}
      />
      <div role="status" className={styles.annonce} data-vide={!annonce || undefined}>
        {annonce && (
          <>
            <span>{annonce.phrase}</span>
            {annonce.seance && (
              <button
                type="button"
                className={ui.bouton}
                onClick={() => annonce.seance && void annuler(annonce.seance)}
              >
                Annuler
              </button>
            )}
            <button type="button" className={ui.discret} onClick={() => setAnnonce(null)} aria-label="Fermer">
              ×
            </button>
          </>
        )}
      </div>

      <div className={styles.grille} role="grid" aria-label="Séances du mois">
        {JOURS.map((j) => (
          <div key={j} className={styles.jourSemaine} role="columnheader">
            {j}
          </div>
        ))}
        {grille.flat().map((iso) => {
          const bloc = blocDuJour(listeBlocs, iso, jour)
          const duMois = Number(iso.slice(5, 7)) === mois + 1
          const duJour = periodesDuJour(listePeriodes, iso)
          // Le nom se lit au premier jour, puis au début de chaque semaine.
          const nommees = duJour.filter((p) => p.debut === iso || depuisIso(iso).getDay() === 1)
          return (
            <div
              key={iso}
              role="gridcell"
              className={styles.case}
              data-hors-mois={!duMois || undefined}
              data-aujourdhui={iso === jour || undefined}
              data-periode={duJour[0]?.couleur}
              data-choisi={coloriage.choisi(iso) || undefined}
              data-accueille={(glissee && iso >= jour) || undefined}
              data-survol={(glissee && survol === iso) || undefined}
              onDragEnter={(e) => viser(e, iso)}
              onDragOver={(e) => viser(e, iso)}
              onDrop={(e) => {
                if (!glissee || iso < jour) return
                e.preventDefault()
                void poser(glissee, iso)
              }}
              title={
                [
                  ...duJour.map((p) => p.libelle),
                  ...(bloc ? [`${TYPES_BLOC[bloc.type]} — ${bloc.nom}`] : []),
                ].join('\n') || undefined
              }
            >
              <span className={styles.numero}>{Number(iso.slice(8))}</span>
              {coloriage.actif && (
                <button
                  type="button"
                  className={styles.choix}
                  aria-label={dateLongue(iso)}
                  aria-pressed={coloriage.choisi(iso)}
                  {...coloriage.gestes(iso)}
                />
              )}
              {nommees.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={styles.nomPeriode}
                  data-periode={p.couleur}
                  title={p.libelle}
                  onClick={() => setPeriodeOuverte(p)}
                >
                  {p.libelle}
                </button>
              ))}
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
                  data-etat={p.statut ?? 'prevue'}
                  draggable={p.statut !== 'abandonnee'}
                  data-glissee={glissee === p || undefined}
                  onDragStart={(e) => {
                    // Firefox ne commence rien sans donnée.
                    e.dataTransfer.setData('text/plain', p.titre)
                    e.dataTransfer.effectAllowed = 'move'
                    setGlissee(p)
                  }}
                  onDragEnd={() => {
                    setGlissee(null)
                    setSurvol(null)
                  }}
                  title={
                    `${TYPES_SEANCE[p.type_seance]} · ${ETATS[p.statut ?? 'prevue']}` +
                    (p.prevue_le ? ` (au lieu du ${dateCourte(p.prevue_le)})` : '')
                  }
                  onClick={() => setPrevueOuverte({ prevue: p })}
                >
                  <span className={styles.nomSeance}>{p.titre}</span>
                  <span className="sr-only">
                    , {TYPES_SEANCE[p.type_seance]}, {ETATS[p.statut ?? 'prevue']}
                  </span>
                </button>
              ))}
            </div>
          )
        })}
      </div>

      <ListePeriodes periodes={periodesEntre(listePeriodes, debut, fin)} ouvrir={setPeriodeOuverte} />
      <ul className={styles.legende} aria-label="Légende">
        {Object.entries(TYPES_SEANCE).map(([type, libelle]) => (
          <li key={type} data-type={type}>
            {libelle}
          </li>
        ))}
        <li data-etat="faite">Faite (plein)</li>
        <li data-etat="prevue">Prévue (pointillé)</li>
        <li data-etat="a_rattraper">À rattraper</li>
        <li data-etat="abandonnee">Abandonnée (barrée)</li>
      </ul>
      <p className={styles.aide}>
        Glisse une séance prévue vers un autre jour, ou ouvre-la pour choisir une date.
      </p>

      <AnimatePresence>
        {ouverte && <Detail seance={ouverte} exercices={listeExercices} fermer={() => setOuverte(null)} />}
        {prevueOuverte && (
          <DetailPrevue
            prevue={prevueOuverte.prevue}
            proposition={prevueOuverte.proposition ?? null}
            change={(phrase) => change(phrase, prevueOuverte.prevue)}
            exercices={listeExercices}
            fermer={() => setPrevueOuverte(null)}
          />
        )}
        {periodeOuverte && (
          <PanneauPeriode
            brouillon={periodeOuverte}
            fait={(phrase) => {
              setPeriodeOuverte(null)
              setAnnonce({ phrase, seance: null })
              rechargerPeriodes()
            }}
            fermer={() => setPeriodeOuverte(null)}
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
  proposition,
  change,
  exercices,
  fermer,
}: {
  prevue: SeancePrevue
  proposition: { au: string; avertissements: string[]; erreur?: string } | null
  change: (phrase: string) => void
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
          {TITRES_ETAT[prevue.statut ?? 'prevue']} · {dateLongue(prevue.date)}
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
        <Decaler seance={prevue} proposition={proposition} fait={change} />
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
