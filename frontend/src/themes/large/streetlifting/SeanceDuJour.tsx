import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'

import type { SeanceDuJour } from '../../../api/types'
import { aujourdhui, chargeSansUnite, dateLongue, depuisIso, kg, nombre } from '../../../commun/format'
import { cransDuBloc, TYPES_BLOC } from '../../../espaces/streetlifting/chronologie'
import { Consignes } from '../../../espaces/streetlifting/Consignes'
import { parSerie } from '../../../espaces/streetlifting/execution'
import { EtiquetteMethode } from '../../../espaces/streetlifting/EtiquetteMethode'
import { MonteeEnCharge } from '../../../espaces/streetlifting/MonteeEnCharge'
import { PeseeRapide } from '../../../espaces/streetlifting/PeseeRapide'
import { RenfoPrevu } from '../../../espaces/streetlifting/RenfoPrevu'
import { RaisonsDeCharge } from '../../../espaces/streetlifting/SeanceDuJourRaisons'
import { TYPES_SEANCE } from '../../../espaces/streetlifting/types'
import ui from '../../../espaces/streetlifting/ui.module.css'
import { useSeanceDuJour } from '../../../espaces/streetlifting/useSeanceDuJour'
import { Compteur } from '../pieces/Compteur'
import { Plaque } from '../pieces/Plaque'
import { Pochoir } from '../pieces/Pochoir'
import { Greement } from './Greement'
import styles from './SeanceDuJour.module.css'
import { cleDeSeance, hisses, type Serie, seriesDe, useSeriesHissees } from './series'

type Proposition = SeanceDuJour['propositions'][number]
type Bloc = NonNullable<SeanceDuJour['bloc']>
type EnBloc = SeanceDuJour & { bloc: Bloc }

/** Au-delà, les cases d'un exercice n'ont plus la place d'écrire « Série 7 » en entier. */
const CASES_LARGES = 6
const entier = (v: number) => nombre(Math.round(v))
const typographier = (texte: string) => texte.replaceAll("'", '’')

/**
 * La séance du jour, peinte sur la coque : chaque charge en grand, une case par série. À droite, la même
 * séance pend au bout d'une corde. On tire la poignée, on touche une case ou on appuie sur Espace : le
 * poids monte d'un cran.
 */
export function SeanceDuJourLarge() {
  const { donnees, recharger } = useSeanceDuJour()

  if (donnees.etat === 'chargement') return <p className={styles.attente}>Calcul de la séance…</p>
  if (donnees.etat === 'erreur')
    return (
      <p className={`${ui.erreur} ${styles.erreur}`} role="alert">
        {donnees.message}
      </p>
    )
  const seance = donnees.valeur
  if (!seance.bloc) return <SansBloc message={seance.message} />
  const cle = cleDeSeance(seance)
  return <EnSeance key={cle} cle={cle} seance={seance as EnBloc} recharger={recharger} />
}

function SansBloc({ message }: { message?: string | null }) {
  return (
    <section className={styles.sansBloc}>
      <h2>Pas de bloc en cours</h2>
      <p>{message}</p>
      <div>
        <Link className={ui.principal} to="/objectifs/blocs">
          Importer un bloc
        </Link>
        <Link className={ui.bouton} to="/streetlifting/saisie">
          Saisir une séance libre
        </Link>
      </div>
    </section>
  )
}

/** Vrai si la touche Espace sert déjà à autre chose. */
function espacePris(e: KeyboardEvent): boolean {
  const el = e.target as HTMLElement | null
  return (
    e.defaultPrevented ||
    e.altKey ||
    e.ctrlKey ||
    e.metaKey ||
    !!el?.closest?.('a, button, input, textarea, select, summary, [contenteditable], [role="dialog"]') ||
    !!document.querySelector('[role="dialog"], [aria-modal="true"]')
  )
}

function EnSeance({ cle, seance, recharger }: { cle: string; seance: EnBloc; recharger: () => void }) {
  const naviguer = useNavigate()
  const [consigne, setConsigne] = useState(false)
  const { propositions, poids } = seance
  const series = useMemo(() => seriesDe({ propositions, poids }), [propositions, poids])
  const { hissees, basculer, prochaine } = useSeriesHissees(cle, series)
  const finie = series.length > 0 && !prochaine

  const suivante = prochaine?.cle
  const hisser = useCallback(() => {
    if (suivante) basculer(suivante)
  }, [suivante, basculer])
  useEffect(() => {
    const auClavier = (e: KeyboardEvent) => {
      if (e.key !== ' ' || e.repeat || espacePris(e)) return
      e.preventDefault()
      hisser()
    }
    window.addEventListener('keydown', auClavier)
    return () => window.removeEventListener('keydown', auClavier)
  }, [hisser])

  const type = seance.type_seance ?? undefined
  const nom = seance.nom ?? 'Séance libre'
  const enCours = propositions[prochaine?.exercice ?? propositions.length - 1]
  const blocs = (seance.reunies ?? []).length > 1 ? (seance.reunies ?? []) : null
  const [liste, encore, mesurer] = useSuite<HTMLDivElement>()

  return (
    <section className={styles.page} data-exercices={Math.min(4, propositions.length)}>
      <header className={styles.tete}>
        <p className={styles.quand}>
          {/* Tracée tant qu'il reste une série, peinte quand tout est hissé. */}
          {type ? (
            <Plaque type={type} faite={finie}>
              {TYPES_SEANCE[type]}
            </Plaque>
          ) : (
            <Plaque type={null} couleur="var(--blanc-voile)" faite={finie}>
              {TYPES_BLOC[seance.bloc.type]}
            </Plaque>
          )}
          <span>{jourDe(seance.prevue_le)}</span>
        </p>
        <h2 className={styles.nom} style={{ ['--n' as string]: Math.max(8, nom.length) }}>
          <span className="sr-only">{nom}</span>
          <span aria-hidden="true">
            {nom.split(' ').map((mot, i) => (
              <Pochoir key={i} texte={mot} approche={0.014} />
            ))}
          </span>
        </h2>
        <div className={styles.infos}>
          {blocs ? (
            blocs.map((r) => <Avancement key={r.bloc.id} bloc={r.bloc} seance={r.nom ?? undefined} />)
          ) : (
            <Avancement bloc={seance.bloc} />
          )}
          {seance.consigne && (
            <button
              type="button"
              className={styles.lien}
              aria-expanded={consigne}
              onClick={() => setConsigne(!consigne)}
            >
              Consigne du programme
            </button>
          )}
        </div>
        {blocs && <p className="sr-only">Les voici en une seule séance ; elle comptera pour chacun.</p>}
      </header>

      <div
        className={styles.suite}
        ref={liste}
        onScroll={mesurer}
        onAnimationEnd={mesurer}
        data-encore={encore}
      >
        <div className={styles.avant}>
          {seance.message && <p>{seance.message}</p>}
          {(!poids || !poids.a_jour) && (
            <PeseeRapide
              apresPesee={recharger}
              raison={
                poids
                  ? 'Ta dernière pesée date de plus de trois semaines.'
                  : 'Sans ton poids, les charges ne peuvent pas être calculées.'
              }
            />
          )}
          {consigne && seance.consigne && <p className={styles.consigne}>{typographier(seance.consigne)}</p>}
          {seance.forme && seance.forme.consignes.length > 0 && (
            <div className={styles.forme} role="note">
              <b>Forme du jour</b>
              <ul>
                {seance.forme.consignes.map((c) => (
                  <li key={c}>{typographier(c)}</li>
                ))}
              </ul>
              <Link to="/vie-courante" className={styles.lien}>
                Voir ma récupération
              </Link>
            </div>
          )}
          <MonteeEnCharge paliers={seance.echauffement} test={type === 'test'} />
        </div>
        <ol className={styles.exercices}>
          {propositions.map((p, i) => (
            <Exercice
              key={`${p.exercice_id}-${i}`}
              proposition={p}
              rang={i}
              type={p.type_seance ?? type}
              series={series.filter((s) => s.exercice === i)}
              hissees={hissees}
              prochaine={suivante}
              basculer={basculer}
            />
          ))}
        </ol>
        <RenfoPrevu renfo={seance.renfo} />
      </div>

      <footer className={styles.carene}>
        <Bilan series={series} hissees={hissees} seance={seance} />
        <button
          type="button"
          className={`${ui.principal} ${styles.saisir}`}
          data-finie={finie || undefined}
          onClick={() => naviguer('/streetlifting/saisie', { state: { seanceDuJour: seance } })}
        >
          Saisir la séance
        </button>
      </footer>

      {enCours && (
        <Greement
          charge={enCours.lest_kg}
          externe={enCours.charge_externe ?? false}
          corps={poids?.kg ?? null}
          maximum={Math.max(1, ...propositions.map((p) => p.lest_kg ?? 0))}
          series={series.map((s) => ({
            cle: s.cle,
            dit: s.dit,
            type: propositions[s.exercice]?.type_seance ?? type,
          }))}
          faites={hissees}
          hisser={hisser}
        />
      )}
    </section>
  )
}

/** « Samedi 26 décembre, dans 2 jours » ; sans date prévue, c'est pour aujourd'hui. */
function jourDe(iso: string | null | undefined): string {
  const jour = iso ?? aujourdhui()
  const ecart = Math.round((depuisIso(jour).getTime() - depuisIso(aujourdhui()).getTime()) / 864e5)
  const nom = dateLongue(jour)
  const quand =
    ecart === 0 ? 'aujourd’hui' : ecart === 1 ? 'demain' : ecart > 1 ? `dans ${ecart} jours` : 'en retard'
  return `${nom.charAt(0).toUpperCase()}${nom.slice(1)}, ${quand}`
}

/** Où en est le bloc : une case par séance, peinte si elle est faite, tracée si elle est à venir. */
function Avancement({ bloc, seance }: { bloc: Bloc; seance?: string }) {
  return (
    <div className={styles.avancement}>
      <ol
        role="progressbar"
        aria-label={`Avancement du bloc ${bloc.nom}`}
        aria-valuemin={1}
        aria-valuemax={bloc.total}
        aria-valuenow={bloc.numero}
        aria-valuetext={`Séance ${bloc.numero} sur ${bloc.total}`}
      >
        {cransDuBloc(bloc.numero, bloc.total).map((etat, i) => (
          <li key={i} data-etat={etat} />
        ))}
      </ol>
      <span title={`${bloc.nom} (${TYPES_BLOC[bloc.type]})`}>
        {seance && <b>{seance}, </b>}
        séance {bloc.numero} sur {bloc.total} de {bloc.nom}
      </span>
    </div>
  )
}

function Exercice({
  proposition: p,
  rang,
  type,
  series,
  hissees,
  prochaine,
  basculer,
}: {
  proposition: Proposition
  rang: number
  type: string | null | undefined
  series: Serie[]
  hissees: ReadonlySet<string>
  prochaine: string | undefined
  basculer: (cle: string) => void
}) {
  const toutes = series.every((s) => hissees.has(s.cle))
  const ici = series.some((s) => s.cle === prochaine)
  const place = useRef<HTMLLIElement>(null)
  const avant = useRef(ici)
  // La liste suit l'exercice en cours, quand on y arrive en hissant ; à l'ouverture, elle reste en haut.
  useEffect(() => {
    if (ici && !avant.current) place.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })
    avant.current = ici
  }, [ici])
  return (
    <li
      ref={place}
      className={styles.exercice}
      data-finie={toutes || undefined}
      style={{ ['--i' as string]: rang } as CSSProperties}
    >
      <div className={styles.programme}>
        <h3>
          {p.exercice} <EtiquetteMethode methode={p.methode} />
        </h3>
        <p className={styles.effort}>effort visé {nombre(p.rpe_cible)} sur 10</p>
        <Consignes ligne={p} />
        <p className={styles.charge}>
          {p.lest_kg === null ? (
            <span className={styles.enMots}>À choisir</span>
          ) : p.lest_kg === 0 && !p.charge_externe ? (
            <span className={styles.enMots}>Poids du corps</span>
          ) : (
            <>
              <Pochoir texte={chargeSansUnite(p.lest_kg, p.charge_externe)} approche={0.022} />
              <small> kg</small>
            </>
          )}
        </p>
      </div>
      <div className={styles.travail}>
        <ul
          className={styles.cases}
          aria-label={`${p.exercice}, ${p.series} séries de ${parSerie(p)}`}
          data-serrees={p.series > CASES_LARGES || undefined}
          style={{ ['--cases' as string]: p.series }}
        >
          {series.map((s) => {
            const faite = hissees.has(s.cle)
            const ici = s.cle === prochaine
            return (
              <li key={s.cle}>
                <button
                  type="button"
                  className={styles.case}
                  data-type={type ?? undefined}
                  data-ici={ici || undefined}
                  aria-pressed={faite}
                  aria-label={`${p.exercice}, série ${s.rang + 1} : ${s.tenue ? `${s.dit} à tenir` : `${s.dit} répétitions`}`}
                  // Sans prendre le focus : Espace, ensuite, hisse la série suivante au lieu de défaire celle-ci.
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => basculer(s.cle)}
                >
                  <span>
                    {p.series > CASES_LARGES
                      ? s.rang + 1
                      : faite
                        ? s.tenue
                          ? 'Tenue'
                          : 'Hissée'
                        : ici
                          ? s.tenue
                            ? 'À tenir'
                            : 'À hisser'
                          : `Série ${s.rang + 1}`}
                  </span>
                  <b>{s.dit}</b>
                </button>
              </li>
            )
          })}
        </ul>
        <RaisonsDeCharge exercice={p.exercice} raisons={p.justifications} className={styles.raisons} />
      </div>
    </li>
  )
}

/** Sur la carène : les séries et les kilos hissés. Une charge inconnue n'est pas comptée, et c'est dit. */
function Bilan({
  series,
  hissees,
  seance,
}: {
  series: Serie[]
  hissees: ReadonlySet<string>
  seance: EnBloc
}) {
  const faites = series.filter((s) => hissees.has(s.cle))
  const total = hisses(series)
  const inconnues = series.some((s) => s.kg === null)
  const auCorps = seance.propositions.some((p) => !p.charge_externe)
  return (
    <div className={styles.bilan} role="status">
      <p>
        <Compteur className={styles.nombre} valeur={faites.length} ecrire={entier} duree={300} /> série
        {faites.length > 1 ? 's' : ''} sur {series.length}
      </p>
      {total > 0 && (
        <p>
          <Compteur className={styles.nombre} valeur={hisses(faites)} ecrire={entier} duree={900} />
          <span>
            kg hissés sur {entier(total)}
            {inconnues
              ? ', sans les charges à choisir'
              : auCorps && seance.poids
                ? `, avec ton poids de ${kg(seance.poids.kg, 1)}`
                : ''}
          </span>
        </p>
      )}
    </div>
  )
}

/** Dit s'il reste quelque chose à voir plus bas : la liste s'estompe alors au ras de la ligne blanche. */
function useSuite<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [reste, setReste] = useState(false)
  const mesurer = useCallback(() => {
    const el = ref.current
    if (el) setReste(el.scrollHeight - el.clientHeight - el.scrollTop > 6)
  }, [])
  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const observateur = new ResizeObserver(mesurer)
    observateur.observe(el)
    for (const enfant of el.children) observateur.observe(enfant)
    return () => observateur.disconnect()
  }, [mesurer])
  return [ref, reste, mesurer] as const
}
