import { AnimatePresence, motion } from 'motion/react'
import {
  type CSSProperties,
  type DragEvent,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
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
  kg,
  nombre,
} from '../../commun/format'
import { exiger, useDonnees } from '../../commun/useDonnees'
import { ContexteTheme } from '../../themes/contexte'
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
import { pistesDuJour, rubansDeLaSemaine } from './rubans'
import { preparerLaMain, prendreEnMain } from './seanceEnMain'
import { TYPES_SEANCE } from './types'
import ui from './ui.module.css'
import { useColoriage } from './useColoriage'

const JOURS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']
/** La fin du nom, pour un thème qui a la place de l'écrire en entier. */
const SUITES = ['di', 'di', 'credi', 'di', 'dredi', 'edi', 'anche']
const ETATS = { prevue: 'prévue', a_rattraper: 'à rattraper', abandonnee: 'abandonnée' } as const
const TITRES_ETAT = { prevue: 'Prévue', a_rattraper: 'À rattraper', abandonnee: 'Abandonnée' } as const
const MOIS = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' })

/**
 * Les séances mois par mois : en plein ce qui est fait, en pointillé ce qui est programmé, une couleur par type.
 * Une séance programmée se glisse vers un autre jour ; si son jour passe sans elle, elle reste là, à rattraper.
 */
export function Calendrier() {
  const [{ annee, mois, sens, tour }, setMois] = useState(() => {
    const d = new Date()
    return { annee: d.getFullYear(), mois: d.getMonth(), sens: 0, tour: 0 }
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

  /** `sens` et `tour` disent au thème de quel côté faire entrer le mois, et de recommencer à chaque fois. */
  const avancer = (choisir: (vu: Date) => Date) =>
    setMois((vu) => {
      const d = choisir(new Date(vu.annee, vu.mois, 1))
      const ecart = (d.getFullYear() - vu.annee) * 12 + d.getMonth() - vu.mois
      return ecart === 0
        ? vu
        : { annee: d.getFullYear(), mois: d.getMonth(), sens: Math.sign(ecart), tour: vu.tour + 1 }
    })
  const deplacer = (delta: number) => avancer((vu) => new Date(vu.getFullYear(), vu.getMonth() + delta, 1))

  useEffect(preparerLaMain, [])

  const cadre = useRef<HTMLDivElement>(null)
  const lu = seances.etat === 'pret' && planning.etat === 'pret' && retards.etat === 'pret'
  // Un mois trop chargé pour son cadre se serre d'abord ; il ne défile que si cela ne suffit pas.
  useLayoutEffect(() => {
    const el = cadre.current
    if (!el || typeof ResizeObserver === 'undefined') return
    // La place des cases, et non `scrollHeight` : un pavillon qu'on hisse part de plus bas que la dernière.
    const deborde = () => {
      const [premiere, derniere] = [el.firstElementChild, el.lastElementChild] as HTMLElement[]
      const haut = (derniere?.offsetTop ?? 0) + (derniere?.offsetHeight ?? 0) - (premiere?.offsetTop ?? 0)
      return haut > el.clientHeight + 1
    }
    const serrer = () => {
      delete el.dataset.serre
      delete el.dataset.defile
      if (deborde()) el.dataset.serre = ''
      if (deborde()) el.dataset.defile = ''
    }
    const observateur = new ResizeObserver(serrer)
    observateur.observe(el)
    serrer()
    return () => observateur.disconnect()
  }, [lu, tour, filtre, periodes])
  // S'il défile quand même, la semaine en cours est à l'écran.
  useEffect(() => {
    const el = cadre.current
    const ici = el?.querySelector<HTMLElement>('[data-aujourdhui]')
    if (!el || !lu || el.dataset.defile === undefined) return
    // Rien ne bouge si elle se voit déjà en entier.
    const bas = ici ? ici.offsetTop + ici.offsetHeight : 0
    el.scrollTop = Math.max(0, bas - el.clientHeight)
  }, [lu, tour])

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

  // Le compte du mois affiché, sans les jours des mois voisins.
  const duMoisAffiche = (iso: string) => Number(iso.slice(5, 7)) === mois + 1
  const faites = [...parJour].reduce((n, [iso, s]) => n + (duMoisAffiche(iso) ? s.length : 0), 0)
  const programmees = [...prevuesParJour].flatMap(([iso, p]) => (duMoisAffiche(iso) ? p : []))
  const aVenir = programmees.filter((p) => (p.statut ?? 'prevue') === 'prevue').length
  const manquees = programmees.filter((p) => p.statut === 'a_rattraper').length

  return (
    <section
      className={styles.calendrier}
      data-coloriage={coloriage.actif || undefined}
      data-deplace={glissee !== null || undefined}
      data-sens={sens === 0 ? undefined : sens > 0 ? 'suivant' : 'precedent'}
      data-tour={tour % 2 === 0 ? 'pair' : 'impair'}
    >
      <header className={styles.entete}>
        <h1 className={`${ui.titre} ${styles.mois}`}>
          <span>{MOIS.format(new Date(annee, mois, 1))}</span>
        </h1>
        <div className={styles.commandes}>
          <button
            type="button"
            className={`${ui.bouton} ${styles.bouton}`}
            onClick={() => deplacer(-1)}
            aria-label="Mois précédent"
          >
            ←
          </button>
          <button
            type="button"
            className={`${ui.bouton} ${styles.bouton}`}
            onClick={() => avancer(() => new Date())}
          >
            Aujourd’hui
          </button>
          <button
            type="button"
            className={`${ui.bouton} ${styles.bouton}`}
            onClick={() => deplacer(1)}
            aria-label="Mois suivant"
          >
            →
          </button>
          <select
            className={`${ui.champ} ${styles.filtre}`}
            data-actif={filtre !== null || undefined}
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
            className={`${ui.bouton} ${styles.bouton}`}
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

      {/* Ces enveloppes n'existent que pour les thèmes qui placent chaque morceau ; ailleurs, elles s'effacent. */}
      <div className={styles.avis}>
        {seances.etat === 'erreur' && <p className={ui.erreur}>{seances.message}</p>}
        {planning.etat === 'erreur' && <p className={ui.erreur}>{planning.message}</p>}
        {periodes.etat === 'erreur' && <p className={ui.erreur}>{periodes.message}</p>}

        <ARattraper
          seances={retards.etat === 'pret' ? retards.valeur : []}
          fait={(phrase, seance) => change(phrase, seance)}
        />
      </div>
      <div role="status" className={styles.annonce} data-vide={!annonce || undefined}>
        {annonce && (
          <>
            <span>{annonce.phrase}</span>
            {annonce.seance && (
              <button
                type="button"
                className={`${ui.bouton} ${styles.bouton}`}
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

      <div className={styles.grille} ref={cadre} role="grid" aria-label="Séances du mois">
        {JOURS.map((j, i) => (
          <div key={j} className={styles.jourSemaine} role="columnheader" data-fin={SUITES[i]}>
            {j}
          </div>
        ))}
        {grille.flat().map((iso, rang) => {
          const semaine = grille[Math.floor(rang / 7)] ?? []
          const rubans = rubansDeLaSemaine(listePeriodes, semaine)
          const bloc = blocDuJour(listeBlocs, iso, jour)
          const duMois = Number(iso.slice(5, 7)) === mois + 1
          const duJour = periodesDuJour(listePeriodes, iso)
          // Le nom se lit au premier jour, puis au début de chaque semaine.
          const nommees = duJour.flatMap((p) => rubans.filter((r) => r.periode === p && r.de === iso))
          return (
            <div
              key={iso}
              role="gridcell"
              className={styles.case}
              data-hors-mois={!duMois || undefined}
              data-aujourdhui={iso === jour || undefined}
              data-periode={duJour[0]?.couleur}
              data-vient={(duJour[0] && duJour[0].debut < iso) || undefined}
              data-continue={(duJour[0] && duJour[0].fin > iso) || undefined}
              data-choisi={coloriage.choisi(iso) || undefined}
              data-accueille={(glissee && iso >= jour) || undefined}
              data-survol={(glissee && survol === iso) || undefined}
              style={
                {
                  '--semaine': Math.floor(rang / 7),
                  '--rang': rang,
                  '--pistes': pistesDuJour(rubans, semaine, iso),
                } as CSSProperties
              }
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
              {nommees.map(({ periode: p, jours, piste, commence, finit }) => (
                <button
                  key={p.id}
                  type="button"
                  className={styles.nomPeriode}
                  data-periode={p.couleur}
                  data-commence={commence || undefined}
                  data-finit={finit || undefined}
                  data-dimanche={semaine.indexOf(iso) + jours === 7 || undefined}
                  style={{ '--jours': jours, '--piste': piste } as CSSProperties}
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
                    prendreEnMain(e)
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

      <div className={styles.pied}>
        {seances.etat === 'pret' && planning.etat === 'pret' && (
          <p className={styles.bilan}>
            {faites + aVenir + manquees === 0 && (
              <span>
                {filtre === null ? 'Aucune séance ce mois-ci' : 'Aucune séance avec cet exercice ce mois-ci'}
              </span>
            )}
            {faites > 0 && (
              <span>
                <b>{faites}</b> {faites > 1 ? 'séances faites' : 'séance faite'}
              </span>
            )}
            {aVenir > 0 && (
              <span>
                <b>{aVenir}</b> {aVenir > 1 ? 'prévues' : 'prévue'}
              </span>
            )}
            {manquees > 0 && (
              <span>
                <b>{manquees}</b> à rattraper
              </span>
            )}
          </p>
        )}
        <ListePeriodes periodes={periodesEntre(listePeriodes, debut, fin)} ouvrir={setPeriodeOuverte} />
        <ul className={styles.legende} aria-label="Légende">
          {Object.entries(TYPES_SEANCE).map(([type, libelle]) => (
            <li key={type} data-type={type}>
              {libelle}
            </li>
          ))}
          <li data-etat="faite">
            Faite<span className={styles.dessin}> (plein)</span>
          </li>
          <li data-etat="prevue">
            Prévue<span className={styles.dessin}> (pointillé)</span>
          </li>
          <li data-etat="a_rattraper">À rattraper</li>
          <li data-etat="abandonnee">
            Abandonnée<span className={styles.dessin}> (barrée)</span>
          </li>
        </ul>
      </div>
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

  // Seule la fiche du Large montre aussi le renfo et les muscles : ailleurs, ils se lisent dans l'analyse.
  const large = useContext(ContexteTheme)?.id === 'large'
  const titre = seance.titre ?? seance.nom ?? 'Séance'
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
        <p className={`${ui.etiquette} ${styles.quand}`}>{dateLongue(seance.date)}</p>
        <h2 className={ui.titre} data-long={estLong(titre) || undefined}>
          {titre}
        </h2>
        <p className={styles.type} data-type={seance.type_seance}>
          <span>{TYPES_SEANCE[seance.type_seance ?? 'volume']}</span>
          {seance.nom && seance.nom !== seance.titre && (
            <span>
              <i className={styles.point}> · </i>
              {seance.nom}
            </span>
          )}
        </p>
        <div className={styles.chiffres}>
          <p className={styles.meta}>
            {seance.ressenti && (
              <span className={styles.ressenti} data-couleur={couleurRessenti(seance.ressenti)}>
                Ressenti <span className={styles.valeur}>{seance.ressenti}/10</span>
              </span>
            )}
            {seance.poids_du_corps_kg && (
              <span className={styles.poids}>
                Poids du corps <span className={styles.valeur}>{kg(seance.poids_du_corps_kg, 1)}</span>
              </span>
            )}
          </p>

          <SeanceReconnue programme={seance.programme} />

          {seance.records.length > 0 && (
            <ul className={styles.records}>
              {seance.records.map((r) => (
                <li key={r.exercice_id}>
                  <span className={ui.etiquette}>
                    1RM<i className={styles.point}> ·</i> {nom(r.exercice_id)}
                  </span>
                  <span className={ui.chiffre}>{chargeSansUnite(r.e1rm_lest_kg, r.charge_externe)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {groupes.map((g, i) => (
          <div key={i} className={styles.groupe}>
            <h3>
              {nom(g.exercice_id)}
              {(g.montee || g.series[0]?.module === 'test') && (
                <span className={styles.nature}>
                  <i className={styles.point}> ·</i> {g.montee ? 'échauffement' : 'tentative'}
                </span>
              )}
            </h3>
            <ol>
              {g.series.map((s) => (
                <li key={s.id} data-echec={s.echec || undefined}>
                  <span className={styles.fois}>
                    <span>{s.reps}</span> × <span>{charge(s.lest_kg ?? 0, externe(g.exercice_id))}</span>
                  </span>
                  <span className={styles.rpe} data-vide={!s.rpe || undefined}>
                    {s.rpe ? `RPE ${nombre(s.rpe)}` : '—'}
                  </span>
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

        {large && seance.renfo.length > 0 && (
          <div className={styles.groupe}>
            <h3>Renfo</h3>
            <ul className={styles.muscles}>
              {seance.renfo.map((r) => (
                <li key={r.id}>
                  <span>{nom(r.exercice_id)}</span>
                  <b>{r.series > 1 ? `${r.series} séries` : '1 série'}</b>
                </li>
              ))}
            </ul>
          </div>
        )}
        {seance.note && <p className={styles.note}>« {seance.note} »</p>}
        {large && (seance.impact ?? []).length > 0 && <Muscles impact={seance.impact ?? []} />}

        <div className={styles.actions}>
          <Link className={`${ui.principal} ${styles.principal}`} to={`/streetlifting/saisie/${seance.id}`}>
            Modifier
          </Link>
          <button type="button" className={`${ui.bouton} ${styles.bouton}`} onClick={fermer}>
            Fermer
          </button>
        </div>
      </motion.aside>
    </>
  )
}

/** Les muscles que la séance a fait travailler, du plus au moins, en séries équivalentes. */
function Muscles({ impact }: { impact: NonNullable<SeanceLue['impact']> }) {
  const plus = Math.max(...impact.map((m) => m.series_equivalentes), 0.1)
  return (
    <div className={styles.groupe}>
      <h3>
        Muscles sollicités <span className={styles.nature}>en séries équivalentes</span>
      </h3>
      <ul className={styles.muscles}>
        {impact.map((m) => (
          <li key={m.code} style={{ '--part': m.series_equivalentes / plus } as CSSProperties}>
            <span>{m.nom}</span>
            <b>{nombre(Math.round(m.series_equivalentes * 10) / 10)}</b>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Un titre qui prendrait trop de lignes en très grand. */
const estLong = (titre: string) => titre.length > 26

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
        <p className={`${ui.etiquette} ${styles.quand}`}>
          <span data-etat={prevue.statut ?? 'prevue'}>{TITRES_ETAT[prevue.statut ?? 'prevue']}</span>
          <i className={styles.point}> ·</i> {dateLongue(prevue.date)}
          {prevue.date_fin && prevue.date_fin !== prevue.date ? ` au ${dateLongue(prevue.date_fin)}` : ''}
        </p>
        <h2 className={ui.titre} data-long={estLong(prevue.titre) || undefined}>
          {prevue.titre}
        </h2>
        <p className={styles.type} data-type={prevue.type_seance}>
          <span>{TYPES_SEANCE[prevue.type_seance]}</span>
          <span>
            <i className={styles.point}> · </i>
            {prevue.bloc_nom}
          </span>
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
              <span className={styles.aFaire}>
                <span className={styles.valeur}>
                  {e.series} × {e.reps}
                </span>
                {e.charge_kg != null && (
                  <span className={styles.valeur}>
                    <i className={styles.point}> · </i>
                    {charge(e.charge_kg, exercice(e.exercice_id)?.charge_externe)}
                  </span>
                )}
                {e.rpe_cible != null && (
                  <span className={styles.rpe}>
                    <i className={styles.point}> · </i>RPE {nombre(e.rpe_cible)}
                  </span>
                )}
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
            className={`${ui.principal} ${styles.principal}`}
            onClick={() => naviguer('/streetlifting/saisie', { state: { prevue } })}
          >
            Faire cette séance
          </button>
          <button type="button" className={`${ui.bouton} ${styles.bouton}`} onClick={fermer}>
            Fermer
          </button>
        </div>
      </motion.aside>
    </>
  )
}
