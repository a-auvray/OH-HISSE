import { Link } from 'react-router'

import type { BlocLu, ObjectifLu } from '../../api/types'
import { Depliant } from '../../commun/Depliant'
import { aujourdhui, dateCourte, dateLongue, isoLocal, nombre } from '../../commun/format'
import styles from './Blocs.module.css'
import { phraseDuJournal } from './changements'
import { lireConsigne } from './consigne'
import {
  type EtatSeance,
  placeDuJour,
  prochaineSeance,
  type SeancePlacee,
  seancesDuModele,
  toutesLesSeances,
} from './etatDesSeances'
import { ReglagesBloc } from './ReglagesBloc'
import { TYPES_SEANCE } from './types'
import ui from './ui.module.css'

/** Au-delà, les séances passées et lointaines se rangent sous un dépli. */
const LIGNES = 10

const ETATS: Readonly<Record<EtatSeance, string>> = {
  faite: 'faite',
  prevue: '',
  retard: 'à rattraper',
  abandonnee: 'abandonnée',
}

const majuscule = (texte: string) => texte.charAt(0).toUpperCase() + texte.slice(1)
const minuscule = (texte: string) => texte.charAt(0).toLowerCase() + texte.slice(1)
const accord = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`

function demain(): string {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  return isoLocal(d)
}

/** « 3 séances faites, 2 à venir, 3 abandonnées » : tout est compté, rien n'est caché dans un total. */
function compte(bloc: BlocLu, seances: readonly SeancePlacee[]): string {
  if (seances.length === 0) return `${bloc.seances_realisees} / ${accord(bloc.seances_total, 'séance')}`
  const combien = (etat: EtatSeance) => seances.filter((s) => s.etat === etat).length
  const faites = combien('faite')
  const abandonnees = combien('abandonnee')
  return [
    faites === 0 ? 'Aucune séance faite' : `${accord(faites, 'séance')} faite${faites > 1 ? 's' : ''}`,
    combien('retard') > 0 && `${combien('retard')} à rattraper`,
    combien('prevue') > 0 && `${combien('prevue')} à venir`,
    abandonnees > 0 && `${abandonnees} abandonnée${abandonnees > 1 ? 's' : ''}`,
  ]
    .filter(Boolean)
    .join(', ')
}

/** Un programme : où j'en suis sur sa corde, la prochaine séance en grand, puis une ligne courte par séance. */
export function Programme({
  bloc,
  objectifs,
  apresModification,
  replie = false,
}: {
  bloc: BlocLu
  objectifs: ObjectifLu[]
  apresModification: () => void
  /** Sous le dépli qui porte déjà son nom. */
  replie?: boolean
}) {
  const jour = aujourdhui()
  const toutes = toutesLesSeances(bloc, jour)
  const lignes = seancesDuModele(bloc, jour)
  const fin = bloc.fin ?? bloc.fin_prevue
  const prochaine = prochaineSeance(bloc, jour)

  return (
    <article className={styles.bloc} aria-label={bloc.nom} data-actif={bloc.actif || undefined}>
      <header className={styles.enteteBloc}>
        {!replie && <h2 className={ui.titre}>{bloc.nom}</h2>}
        <p>
          {compte(bloc, toutes)}
          {fin && `. ${bloc.fin ? 'Terminé' : 'Fin'} le ${dateCourte(fin)}`}
        </p>
      </header>

      {(bloc.adaptations ?? []).length > 0 && (
        <ul className={styles.adaptations} aria-label="Ce que tes séances changent à la suite">
          {(bloc.adaptations ?? []).map((phrase) => (
            <li key={phrase}>{phrase}</li>
          ))}
        </ul>
      )}

      {toutes.length > 0 && (
        <Frise
          seances={toutes}
          jour={jour}
          prochaine={prochaine ? toutes.findIndex((s) => s.etat === prochaine.etat) : -1}
        />
      )}

      <div className={styles.corps}>
        {prochaine ? (
          <Prochaine bloc={bloc} seance={prochaine} jour={jour} />
        ) : (
          !replie &&
          toutes.length > 0 && (
            <section className={styles.prochaine}>
              <p className={styles.grand}>Programme terminé</p>
            </section>
          )
        )}
        <Seances bloc={bloc} lignes={lignes} prochaine={prochaine?.rang ?? null} />
      </div>

      <ReglagesBloc bloc={bloc} objectifs={objectifs} apresModification={apresModification} />
    </article>
  )
}

/** La corde datée : une plaque par séance, à son jour ; aujourd'hui y est accroché. Dite en toutes lettres dessous. */
function Frise({
  seances,
  jour,
  prochaine,
}: {
  seances: readonly SeancePlacee[]
  jour: string
  prochaine: number
}) {
  const place = placeDuJour(seances, jour)
  const [premiere, derniere] = [seances[0], seances.at(-1)]
  return (
    <div className={styles.frise} style={{ ['--n' as string]: seances.length }} aria-hidden="true">
      {seances.map((s, i) => (
        <i
          key={i}
          className={styles.plaque}
          data-type={s.type ?? undefined}
          data-etat={s.etat}
          data-prochaine={i === prochaine || undefined}
          title={[s.titre, s.date && dateCourte(s.date), ETATS[s.etat]].filter(Boolean).join(', ')}
          style={{ ['--x' as string]: s.x, ['--pile' as string]: s.pile }}
        />
      ))}
      {place !== null && (
        <b className={styles.fanal} style={{ ['--x' as string]: place }}>
          {place > 0.08 && place < 0.92 && (
            <span data-serre={place < 0.3 || place > 0.7 || undefined}>aujourd’hui</span>
          )}
        </b>
      )}
      {premiere?.date && <span className={styles.borne}>{dateCourte(premiere.date)}</span>}
      {seances.length > 1 && derniere?.date && (
        <span className={styles.borne} data-fin="">
          {dateCourte(derniere.date)}
        </span>
      )}
    </div>
  )
}

/** Ce qu'il faut retenir de la page : quoi, et quand. */
function Prochaine({ bloc, seance, jour }: { bloc: BlocLu; seance: SeancePlacee; jour: string }) {
  const s = bloc.seances[seance.rang]!
  const { travail, lieu } = lireConsigne(s.consigne ?? s.nom)
  const retard = seance.etat === 'retard'
  const ceJour = seance.date !== null && seance.date <= jour
  const quand =
    seance.date === null
      ? null
      : retard
        ? `prévue le ${dateCourte(seance.date)}`
        : ceJour
          ? 'aujourd’hui'
          : seance.date === demain()
            ? 'demain'
            : dateLongue(seance.date)
  return (
    <section className={styles.prochaine} data-retard={retard || undefined} aria-label="Prochaine séance">
      <p className={styles.quand}>
        {retard ? 'À rattraper' : 'Prochaine séance'}
        {quand && (
          <>
            , <strong>{quand}</strong>
          </>
        )}
      </p>
      <p className={styles.grand} data-long={seance.titre.length > 16 || undefined}>
        {seance.titre}
      </p>
      {travail !== seance.titre && (
        <p className={styles.travail}>
          {majuscule(travail)}
          {/[.!?)]$/.test(travail) ? '' : '.'}
          {lieu && ` ${lieu}.`}
        </p>
      )}
      {bloc.actif && (ceJour || seance.date === null) && (
        <Link to="/streetlifting/seance-du-jour" className={`${ui.principal} ${styles.ouvrir}`}>
          Ouvrir la séance
        </Link>
      )}
    </section>
  )
}

function Seances({
  bloc,
  lignes,
  prochaine,
}: {
  bloc: BlocLu
  lignes: readonly SeancePlacee[]
  prochaine: number | null
}) {
  if (lignes.length === 0) return null
  const liste = (partie: readonly SeancePlacee[], nom?: string) => (
    <ol className={styles.seances} aria-label={nom}>
      {partie.map((s) => (
        <li key={s.rang}>
          <UneSeance bloc={bloc} seance={s} prochaine={s.rang === prochaine} />
        </li>
      ))}
    </ol>
  )
  // Un programme de plusieurs mois : celles d'autour d'aujourd'hui, le reste à un geste.
  const debut = Math.max(0, Math.min((prochaine ?? 0) - 1, lignes.length - LIGNES))
  const [avant, autour, apres] =
    lignes.length > LIGNES
      ? [lignes.slice(0, debut), lignes.slice(debut, debut + LIGNES), lignes.slice(debut + LIGNES)]
      : [[], lignes, []]
  return (
    <div className={styles.toutes}>
      {avant.length > 0 && (
        <Depliant titre="Les séances d’avant" apercu={avant.length}>
          {liste(avant)}
        </Depliant>
      )}
      {liste(autour, 'Les séances')}
      {apres.length > 0 && (
        <Depliant titre="Les séances d’après" apercu={apres.length}>
          {liste(apres)}
        </Depliant>
      )}
    </div>
  )
}

/** Une séance = une ligne courte (nom, date, faite ou non). On la touche pour sa consigne. */
function UneSeance({ bloc, seance, prochaine }: { bloc: BlocLu; seance: SeancePlacee; prochaine: boolean }) {
  const s = bloc.seances[seance.rang]!
  const lue = lireConsigne(s.consigne ?? s.nom)
  const faites = (bloc.faites ?? []).filter((f) => f.rang_modele === seance.rang).map((f) => f.date)
  const journal = (bloc.changements ?? []).find((c) => c.rang_modele === seance.rang)?.journal ?? []
  const rpe = [...new Set((s.exercices ?? []).flatMap((e) => (e.rpe_cible == null ? [] : [e.rpe_cible])))]
  const prevue = lue.quand ?? (s.date && dateLongue(s.date))
  const precisions = [
    [lue.lieu, prevue && `prévue ${minuscule(prevue)}`],
    [seance.type && TYPES_SEANCE[seance.type], rpe.length > 0 && `RPE visé ${rpe.map(nombre).join(' et ')}`],
    // Une seule fois, la ligne le dit déjà.
    [faites.length > 1 && `faite le ${faites.map(dateCourte).join(', ')}`],
    ...journal.filter((c) => !c.annule).map((c) => [phraseDuJournal(c)]),
  ]
    .map((mots) => mots.filter(Boolean).join(', '))
    .filter(Boolean)

  return (
    <Depliant
      className={styles.ligne}
      titre={
        <>
          <i
            className={styles.plaque}
            data-type={seance.type ?? undefined}
            data-etat={seance.etat}
            aria-hidden="true"
          />
          {seance.titre}
        </>
      }
      apercu={
        <span data-etat={seance.etat} data-prochaine={prochaine || undefined}>
          {ETATS[seance.etat] && <b>{ETATS[seance.etat]}</b>}
          {prochaine && seance.etat === 'prevue' && <b>prochaine</b>}
          {seance.date && <time dateTime={seance.date}>{dateCourte(seance.date)}</time>}
        </span>
      }
    >
      <p>
        {lue.intention && <strong>{lue.intention} : </strong>}
        {lue.intention ? lue.travail : majuscule(lue.travail)}
      </p>
      {precisions.map((phrase, i) => (
        <p key={i} className={styles.precisions}>
          {majuscule(phrase)}
        </p>
      ))}
    </Depliant>
  )
}
