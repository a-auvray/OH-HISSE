import { AnimatePresence, motion } from 'motion/react'
import { type DragEvent, type ReactNode, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'

import type { Exercice, SeanceLue, SeancePrevue, SeanceSupprimee } from '../../api/types'
import {
  charge,
  chargeSansUnite,
  couleurRessenti,
  dateCourte,
  dateLongue,
  kg,
  nombre,
} from '../../commun/format'
import { ConfirmerSuppression, GestesSeance } from './AgirSurSeance'
import { ARattraper } from './ARattraper'
import styles from './Calendrier.module.css'
import { type DuCalendrier, estFaite, memeSeance, nomDe, peutAller } from './changements'
import { SeanceReconnue } from './ChoixProgramme'
import { blocDuJour, TYPES_BLOC } from './chronologie'
import { Decaler } from './Decaler'
import { groupesDeSeries, natureDuGroupe, prisesDuCluster, titreDe } from './detailDeSeance'
import { EditeurPrevue } from './EditeurPrevue'
import { ListePeriodes } from './ListePeriodes'
import { MonteeEnCharge } from './MonteeEnCharge'
import { METHODES } from './modules'
import { consignesEnMots, direRenfo, enSeries, parSerie } from './execution'
import { PanneauPeriode } from './PanneauPeriode'
import { periodesDuJour, periodesEntre } from './periodes'
import { rubansDeLaSemaine } from './rubans'
import { TYPES_SEANCE } from './types'
import ui from './ui.module.css'
import { useApproche } from './useApproche'
import { type Calendrier as Mois, parDate, type Proposition, useCalendrier } from './useCalendrier'

const JOURS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']
const ETATS = { prevue: 'prévue', a_rattraper: 'à rattraper', abandonnee: 'abandonnée' } as const
const TITRES_ETAT = { prevue: 'Prévue', a_rattraper: 'À rattraper', abandonnee: 'Abandonnée' } as const
const MOIS = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' })

/**
 * Les séances mois par mois : en plein ce qui est fait, en pointillé ce qui est programmé, une couleur par type.
 * Toute séance se glisse vers un autre jour, se modifie et se supprime d'ici ; si son jour passe sans elle, une
 * séance programmée reste là, à rattraper.
 */
export function Calendrier() {
  const c = useCalendrier()
  const { annee, mois } = c.vu
  const { jour, grille, coloriage, periodes } = c
  const naviguer = useNavigate()
  const [glissee, setGlissee] = useState<DuCalendrier | null>(null)
  /** La séance prévue s'ouvre pour lire, ou tout de suite pour changer ses exercices. */
  const [aEcrire, setAEcrire] = useState(false)
  const [survol, setSurvol] = useState<string | null>(null)

  // La question ou la séance qui avait le focus vient de partir : « Annuler » prend le relais.
  const annonce = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (c.annonce?.revenir && document.activeElement === document.body)
      annonce.current?.querySelector('button')?.focus({ preventScroll: true })
  }, [c.annonce])
  const { aPoser, setAPoser } = c
  useEffect(() => {
    if (!aPoser) return
    const touche = (e: KeyboardEvent) => e.key === 'Escape' && setAPoser(null)
    window.addEventListener('keydown', touche)
    return () => window.removeEventListener('keydown', touche)
  }, [aPoser, setAPoser])

  const ouvrir = (s: DuCalendrier) => {
    setAEcrire(false)
    c.setAnnonce(null) // elle couvrirait les boutons de la fiche
    if (estFaite(s)) c.setOuverte(s)
    else c.setPrevueOuverte({ prevue: s })
  }
  const modifier = (s: DuCalendrier) => {
    if (estFaite(s)) return void naviguer(`/streetlifting/saisie/${s.id}`)
    setAEcrire(true)
    c.setPrevueOuverte({ prevue: s })
  }
  const deplacer = (s: DuCalendrier) => {
    c.setOuverte(null)
    c.setPrevueOuverte(null)
    coloriage.arreter()
    c.setAPoser(s)
  }
  /** Ce que chaque séance du mois sait faire. */
  const gestes = { c, glissee, ouvrir, modifier, deplacer, prendre: setGlissee, lacher }

  /** La séance glissée passe sur ce jour : l'accepter, si elle peut y aller. */
  function viser(e: DragEvent, iso: string) {
    if (!glissee || !peutAller(glissee, iso, jour)) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    if (survol !== iso) setSurvol(iso)
  }
  function lacher() {
    setGlissee(null)
    setSurvol(null)
  }

  const parJour = parDate(c.seances)
  const prevuesParJour = parDate(c.planning)

  return (
    <section className={styles.calendrier}>
      <header className={styles.entete}>
        <h1 className={`${ui.titre} ${styles.mois}`}>{MOIS.format(new Date(annee, mois, 1))}</h1>
        <div className={styles.commandes} data-occupe={coloriage.actif || aPoser !== null || undefined}>
          {/* À la place du filtre, le temps de choisir : le mois, dessous, ne bouge pas. */}
          <p role="status" className={styles.consigne}>
            {aPoser && `À quel jour mettre « ${nomDe(aPoser)} » ?`}
            {coloriage.actif &&
              (coloriage.depart
                ? 'Choisis maintenant le dernier jour. Tu peux changer de mois.'
                : 'Glisse la souris du premier au dernier jour, ou touche le premier puis le dernier.')}
          </p>
          <button
            type="button"
            className={ui.bouton}
            onClick={() => c.deplacer(-1)}
            aria-label="Mois précédent"
          >
            ←
          </button>
          <button type="button" className={ui.bouton} onClick={c.revenirAujourdhui}>
            Aujourd’hui
          </button>
          <button type="button" className={ui.bouton} onClick={() => c.deplacer(1)} aria-label="Mois suivant">
            →
          </button>
          <select
            className={ui.champ}
            aria-label="Filtrer par exercice"
            value={c.filtre ?? ''}
            onChange={(e) => c.setFiltre(e.target.value ? Number(e.target.value) : null)}
          >
            <option value="">Tous les exercices</option>
            {c.exercices.map((e) => (
              <option key={e.id} value={e.id}>
                {e.nom}
              </option>
            ))}
          </select>
          <button
            type="button"
            className={ui.bouton}
            aria-pressed={coloriage.actif}
            onClick={() => {
              if (aPoser) setAPoser(null)
              else if (coloriage.actif) coloriage.arreter()
              else coloriage.commencer()
            }}
          >
            {coloriage.actif || aPoser ? 'Annuler' : 'Colorier une période'}
          </button>
        </div>
      </header>

      {c.erreurs.map((message, i) => (
        <p key={i} className={ui.erreur}>
          {message}
        </p>
      ))}

      <ARattraper seances={c.retards} fait={c.change} />
      <div ref={annonce} role="status" className={styles.annonce} data-vide={!c.annonce || undefined}>
        {c.annonce && (
          <>
            <span>{c.annonce.phrase}</span>
            {c.annonce.revenir && (
              <button type="button" className={ui.bouton} onClick={() => void c.annonce?.revenir?.()}>
                Annuler
              </button>
            )}
            <button
              type="button"
              className={ui.discret}
              onClick={() => c.setAnnonce(null)}
              aria-label="Fermer"
            >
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
        {grille.flatMap((semaine) => {
          const rubans = rubansDeLaSemaine(periodes, semaine)
          return semaine.map((iso) => {
            const bloc = blocDuJour(c.blocs, iso, jour)
            const duMois = Number(iso.slice(5, 7)) === mois + 1
            const duJour = periodesDuJour(periodes, iso)
            // Le nom se lit au premier jour, puis au début de chaque semaine.
            const nommees = duJour.filter((p) => rubans.some((r) => r.periode === p && r.de === iso))
            return (
              <div
                key={iso}
                role="gridcell"
                className={styles.case}
                data-hors-mois={!duMois || undefined}
                data-aujourdhui={iso === jour || undefined}
                data-periode={duJour[0]?.couleur}
                data-choisi={coloriage.choisi(iso) || undefined}
                data-accueille={[glissee, aPoser].some((s) => s && peutAller(s, iso, jour)) || undefined}
                data-survol={(glissee && survol === iso) || undefined}
                onDragEnter={(e) => viser(e, iso)}
                onDragOver={(e) => viser(e, iso)}
                onDrop={(e) => {
                  if (!glissee || !peutAller(glissee, iso, jour)) return
                  e.preventDefault()
                  lacher()
                  void c.poser(glissee, iso)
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
                {aPoser && peutAller(aPoser, iso, jour) && (
                  <button
                    type="button"
                    className={styles.choix}
                    aria-label={dateLongue(iso)}
                    onClick={() => void c.poser(aPoser, iso)}
                  />
                )}
                {nommees.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={styles.nomPeriode}
                    data-periode={p.couleur}
                    title={p.libelle}
                    onClick={() => c.setPeriodeOuverte(p)}
                  >
                    {p.libelle}
                  </button>
                ))}
                {[...(parJour.get(iso) ?? []), ...(prevuesParJour.get(iso) ?? [])].map((s) => (
                  <Case
                    key={estFaite(s) ? s.id : `${s.bloc_id}-${s.rang_modele}`}
                    seance={s}
                    aDroite={semaine.indexOf(iso) > 4}
                    {...gestes}
                  />
                ))}
              </div>
            )
          })
        })}
      </div>

      <ListePeriodes periodes={periodesEntre(periodes, c.debut, c.fin)} ouvrir={c.setPeriodeOuverte} />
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
      <Supprimees seances={c.supprimees} remettre={(s) => void c.remettre(s)} />

      <AnimatePresence>
        {c.ouverte && (
          <Detail
            seance={c.ouverte}
            c={c}
            deplacer={deplacer}
            fermer={() => {
              c.setASupprimer(null)
              c.setOuverte(null)
            }}
          />
        )}
        {c.prevueOuverte && (
          <DetailPrevue
            prevue={c.prevueOuverte.prevue}
            proposition={c.prevueOuverte.proposition ?? null}
            c={c}
            aEcrire={aEcrire}
            ecrire={setAEcrire}
            fermer={() => {
              c.setASupprimer(null)
              c.setPrevueOuverte(null)
            }}
          />
        )}
        {c.periodeOuverte && (
          <PanneauPeriode
            brouillon={c.periodeOuverte}
            fait={c.periodeChangee}
            fermer={() => c.setPeriodeOuverte(null)}
          />
        )}
      </AnimatePresence>
    </section>
  )
}

/** Une séance dans sa case : elle s'ouvre, se glisse, et ses gestes paraissent quand on s'y attarde. */
function Case({
  seance: s,
  aDroite,
  c,
  glissee,
  ouvrir,
  modifier,
  deplacer,
  prendre,
  lacher,
}: {
  seance: DuCalendrier
  /** Dans les derniers jours de la semaine, ce qui s'ouvre va vers la gauche. */
  aDroite: boolean
  c: Mois
  glissee: DuCalendrier | null
  ouvrir: (s: DuCalendrier) => void
  modifier: (s: DuCalendrier) => void
  deplacer: (s: DuCalendrier) => void
  prendre: (s: DuCalendrier) => void
  lacher: () => void
}) {
  const { proche, autour } = useApproche()
  const faite = estFaite(s)
  const type = s.type_seance ?? 'volume'
  const etat = faite ? 'faite' : (s.statut ?? 'prevue')
  const dit = faite ? 'faite' : ETATS[s.statut ?? 'prevue']
  const demande = c.aSupprimer !== null && !c.ouverte && !c.prevueOuverte && memeSeance(c.aSupprimer, s)
  return (
    <div className={styles.porteur} data-droite={aDroite || undefined} {...autour}>
      <button
        type="button"
        className={styles.seance}
        data-seance
        data-type={type}
        data-etat={etat}
        draggable
        data-glissee={glissee === s || undefined}
        aria-keyshortcuts="Delete"
        onDragStart={(e) => {
          // Firefox ne commence rien sans donnée.
          e.dataTransfer.setData('text/plain', nomDe(s))
          e.dataTransfer.effectAllowed = 'move'
          prendre(s)
        }}
        onDragEnd={lacher}
        onKeyDown={(e) => {
          if (e.key !== 'Delete' && e.key !== 'Backspace') return
          e.preventDefault()
          c.setASupprimer(s)
        }}
        title={
          `${TYPES_SEANCE[type]} · ${dit}` +
          (!faite && s.prevue_le ? ` (au lieu du ${dateCourte(s.prevue_le)})` : '')
        }
        onClick={() => ouvrir(s)}
      >
        {/* « 5×5 » et « +1 » restent accrochés au nom qu'ils suivent. */}
        <span className={styles.nomSeance}>
          {nomDe(s)
            .split(/(\S+ \d\S*(?: \+\d+)?)/)
            .map((bout, i) => (i % 2 ? <span key={i}>{bout}</span> : bout))}
        </span>
        <span className="sr-only">
          , {TYPES_SEANCE[type]}, {dit}
        </span>
      </button>
      {demande ? (
        <ConfirmerSuppression
          seance={s}
          className={styles.question}
          boutons={{ oui: `${ui.bouton} ${styles.oui}`, non: ui.bouton }}
          supprimer={() => c.supprimer(s)}
          garder={() => c.setASupprimer(null)}
        />
      ) : (
        proche &&
        !glissee &&
        !c.aPoser &&
        !c.coloriage.actif && (
          <GestesSeance
            seance={s}
            className={styles.gestes}
            modifier={() => modifier(s)}
            deplacer={() => deplacer(s)}
            supprimer={() => c.setASupprimer(s)}
          />
        )
      )}
    </div>
  )
}

/** Ce qui a quitté le calendrier, replié sous le mois : tout peut y revenir. */
function Supprimees({
  seances,
  remettre,
}: {
  seances: SeanceSupprimee[]
  remettre: (s: SeanceSupprimee) => void
}) {
  if (seances.length === 0) return null
  return (
    <details className={styles.supprimees}>
      <summary>
        {seances.length > 1 ? `${seances.length} séances supprimées` : 'Une séance supprimée'}
      </summary>
      <ul>
        {seances.map((s) => (
          <li key={`${s.seance_id}-${s.bloc_id}-${s.rang_modele}`}>
            <span>
              <b>{s.titre}</b>, {dateLongue(s.date)}
            </span>
            <button
              type="button"
              className={ui.bouton}
              aria-label={`Remettre ${s.titre}, ${dateLongue(s.date)}`}
              onClick={() => remettre(s)}
            >
              Remettre
            </button>
          </li>
        ))}
      </ul>
    </details>
  )
}

/** Les gestes au pied d'une fiche ; supprimer pose la question à leur place. */
function ActionsDeFiche({
  seance,
  c,
  fermer,
  modifier,
  deplacer,
}: {
  seance: DuCalendrier
  c: Mois
  fermer: () => void
  modifier: ReactNode
  deplacer?: (() => void) | undefined
}) {
  if (c.aSupprimer && memeSeance(c.aSupprimer, seance))
    return (
      <div className={styles.actions}>
        <ConfirmerSuppression
          seance={seance}
          className={styles.questionFiche}
          boutons={{ oui: `${ui.bouton} ${styles.oui}`, non: ui.bouton }}
          supprimer={() => c.supprimer(seance)}
          garder={() => c.setASupprimer(null)}
        />
      </div>
    )
  return (
    <div className={styles.actions}>
      {modifier}
      {deplacer && (
        <button type="button" className={ui.bouton} onClick={deplacer}>
          Déplacer
        </button>
      )}
      <button
        type="button"
        className={`${ui.bouton} ${ui.danger}`}
        data-supprimer
        onClick={() => c.setASupprimer(seance)}
      >
        Supprimer
      </button>
      <button type="button" className={ui.bouton} onClick={fermer}>
        Fermer
      </button>
    </div>
  )
}

/** Panneau latéral : la séance réalisée, série par série. */
function Detail({
  seance,
  c,
  deplacer,
  fermer,
}: {
  seance: SeanceLue
  c: Mois
  deplacer: (s: SeanceLue) => void
  fermer: () => void
}) {
  const { exercices } = c
  useEffect(() => {
    const touche = (e: KeyboardEvent) => e.key === 'Escape' && fermer()
    window.addEventListener('keydown', touche)
    return () => window.removeEventListener('keydown', touche)
  }, [fermer])

  const nom = (id: number) => exercices.find((e) => e.id === id)?.nom ?? '?'
  const externe = (id: number) => exercices.find((e) => e.id === id)?.charge_externe ?? false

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
        <h2 className={ui.titre}>{titreDe(seance)}</h2>
        <p className={styles.type} data-type={seance.type_seance}>
          {TYPES_SEANCE[seance.type_seance ?? 'volume']}
          {seance.nom && seance.nom !== seance.titre && ` · ${seance.nom}`}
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

        {groupesDeSeries(seance.series).map((g, i) => (
          <div key={i} className={styles.groupe}>
            <h3>
              {nom(g.exercice_id)}
              {natureDuGroupe(g) && ` · ${natureDuGroupe(g)}`}
            </h3>
            <ol>
              {g.series.map((s) => (
                <li key={s.id} data-echec={s.echec || undefined}>
                  <span>
                    {s.methode === 'maintien' ? parSerie(s) : `${s.reps} ×`}{' '}
                    {charge(s.lest_kg ?? 0, externe(g.exercice_id))}
                  </span>
                  <span>{s.rpe ? `RPE ${nombre(s.rpe)}` : '—'}</span>
                  {s.echec && <span className={styles.echec}>échec</span>}
                  {prisesDuCluster(s) && (
                    <span className={styles.prises}>{prisesDuCluster(s)?.join(' · ')}</span>
                  )}
                  {(consignesEnMots(s).length > 0 || s.menton) && (
                    <span className={styles.prises}>
                      {[
                        ...(prisesDuCluster(s) ? [] : consignesEnMots(s)),
                        ...(s.menton ? [`menton ${s.menton}`] : []),
                      ].join(' · ')}
                    </span>
                  )}
                  {(s.duree_prevue_s ?? s.reps_prevues) != null && (
                    <span className={styles.prevu}>
                      prévu {s.duree_prevue_s ? `${s.duree_prevue_s} s` : `${s.reps_prevues} ×`}{' '}
                      {s.lest_prevu_kg === null ? '?' : charge(s.lest_prevu_kg ?? 0, externe(g.exercice_id))}
                    </span>
                  )}
                </li>
              ))}
            </ol>
          </div>
        ))}

        {seance.note && <p className={styles.note}>« {seance.note} »</p>}

        <ActionsDeFiche
          seance={seance}
          c={c}
          fermer={fermer}
          modifier={
            <Link className={ui.principal} to={`/streetlifting/saisie/${seance.id}`}>
              Modifier
            </Link>
          }
          deplacer={() => deplacer(seance)}
        />
      </motion.aside>
    </>
  )
}

/** Panneau latéral d'une séance programmée : ce qui est prévu, et de quoi la faire. */
function DetailPrevue({
  prevue,
  proposition,
  c,
  aEcrire,
  ecrire,
  fermer,
}: {
  prevue: SeancePrevue
  proposition: Proposition | null
  c: Mois
  /** Vrai : ses exercices se changent, au lieu de se lire. */
  aEcrire: boolean
  ecrire: (oui: boolean) => void
  fermer: () => void
}) {
  const naviguer = useNavigate()
  const exercices: Exercice[] = c.exercices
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
        {aEcrire && exercices.length > 0 ? (
          <EditeurPrevue
            prevue={prevue}
            exercices={exercices}
            habit={{
              formulaire: styles.editeur,
              lignes: styles.lignesEditeur,
              champ: ui.champ,
              bouton: ui.bouton,
              principal: ui.principal,
              mot: styles.aide,
              erreur: ui.erreur,
              gestes: styles.rangGestes,
            }}
            fait={(phrase) => c.change(phrase, prevue, `« ${prevue.titre} » reprend ses exercices d’avant`)}
            fermer={() => ecrire(false)}
          />
        ) : (
          <>
            {prevue.consigne && (
              <p className={styles.note}>
                {prevue.modifiee && 'Le programme disait : '}
                {prevue.consigne}
              </p>
            )}
            {(prevue.adaptations ?? []).map((raison) => (
              <p key={raison} className={styles.adaptation}>
                {raison}
              </p>
            ))}
            <MonteeEnCharge paliers={prevue.echauffement} test={prevue.type_seance === 'test'} />
            <ul className={styles.programme}>
              {prevue.exercices.map((e, i) => (
                <li key={i}>
                  <span className={ui.etiquette}>{exercice(e.exercice_id)?.nom}</span>
                  <span>
                    {enSeries(e)}
                    {[METHODES.find((m) => m.valeur === e.methode)?.nom.toLowerCase(), ...consignesEnMots(e)]
                      .filter(Boolean)
                      .map((mot) => ` · ${mot}`)
                      .join('')}
                    {e.charge_kg != null &&
                      ` · ${charge(e.charge_kg, exercice(e.exercice_id)?.charge_externe)}`}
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
                  <span>{direRenfo(r).slice(r.exercice.length + 2)}</span>
                </li>
              ))}
            </ul>
            <Decaler seance={prevue} proposition={proposition} fait={(phrase) => c.change(phrase, prevue)} />
            <button
              type="button"
              className={ui.principal}
              onClick={() => naviguer('/streetlifting/saisie', { state: { prevue } })}
            >
              Faire cette séance
            </button>
            <ActionsDeFiche
              seance={prevue}
              c={c}
              fermer={fermer}
              modifier={
                <button type="button" className={ui.bouton} onClick={() => ecrire(true)}>
                  Modifier
                </button>
              }
            />
          </>
        )}
      </motion.aside>
    </>
  )
}
