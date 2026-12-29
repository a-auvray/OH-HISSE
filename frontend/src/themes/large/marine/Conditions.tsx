import { AnimatePresence, useIsPresent } from 'motion/react'
import { type ReactNode, useEffect, useId, useMemo, useRef, useState, type WheelEvent } from 'react'
import { Link } from 'react-router'

import type { Conditions, Niveau } from '../../../api/types'
import { nombre } from '../../../commun/format'
import { Fleche, IconeMeteo } from '../../../espaces/marine/Icones'
import { beaufort, lireCodeMeteo, pointCardinal } from '../../../espaces/marine/lecture'
import { titreMarine } from '../../../espaces/marine/titre'
import { monde } from '../monde/monde'
import { useDecalage } from '../monde/useMonde'
import { Compteur } from '../pieces/Compteur'
import styles from './Conditions.module.css'
import { Maree } from './Maree'
import { QuaranteHuit } from './QuaranteHuit'
import { RoseDesVents } from './RoseDesVents'
import {
  courbeDeMaree,
  direFenetre,
  ecrireHeure,
  espacer,
  fenetreVerte,
  HEURE,
  lireA,
  memeJour,
  ms,
  nomDuJour,
  pourLeMonde,
} from './temps'
import { usePlan } from './usePlan'

const NOM: Record<Niveau, string> = { vert: 'Vert', rouge: 'Rouge', noir: 'Noir' }
const PHRASE: Record<Niveau, string> = {
  vert: 'Conditions favorables',
  rouge: 'Sortie déconseillée sans expérience',
  noir: 'Ne pas y aller',
}
const TENDANCE = { montante: 'La mer monte', descendante: 'La mer descend', etale: 'Mer étale' } as const
const MINUTE = 6e4

const majuscule = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

/** L'heure qu'il est, à la minute. */
function useMaintenant(): number {
  const [maintenant, setMaintenant] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setMaintenant(Date.now()), MINUTE)
    return () => clearInterval(id)
  }, [])
  return maintenant
}

/** Vrai si la touche sert déjà ailleurs : un choix de plage, un champ, le curseur, les réglages ouverts. */
const occupe = (e: KeyboardEvent) =>
  e.defaultPrevented ||
  e.altKey ||
  e.ctrlKey ||
  e.metaKey ||
  !!(e.target as HTMLElement | null)?.closest?.(
    'input, textarea, select, [role="radiogroup"], [role="slider"]',
  ) ||
  !!document.querySelector('[data-panneau]')

/**
 * Les conditions de la mer au Large : la grande bouée porte la couleur du danger, la réponse est écrite en
 * grand, la marée traverse l'écran. On tire la marée (ou flèches, ou molette) et le monde entier passe à
 * cette heure : le ciel, les vagues, le feu et tous les chiffres.
 */
export function ConditionsLarge({ conditions, spotId }: { conditions: Conditions; spotId: number | null }) {
  const plan = usePlan(spotId)
  const maintenant = useMaintenant()
  const decalage = useDecalage()
  const [detail, setDetail] = useState(false)
  /** Faux pendant le voyage de départ : encore à l'écran, la page ne répond plus au clavier ni ne règle la mer. */
  const presente = useIsPresent()
  /** Vrai dès que → a été enfoncée ici : tenue depuis l'accueil, elle ne fait pas défiler l'heure. */
  const avance = useRef(false)

  const courbe = useMemo(() => courbeDeMaree(conditions), [conditions])
  const meteo = useMemo(() => pourLeMonde(conditions), [conditions])
  useEffect(() => {
    if (!presente) return
    monde.donnerMeteo(meteo)
    // Le monde lit aussi la météo de lui-même, pour la plage par défaut : ici, c'est la plage choisie qui compte.
    return monde.abonner(() => monde.donnerMeteo(meteo))
  }, [meteo, presente])
  useEffect(
    () => () => {
      // Un autre onglet de Marine montre le présent. Vers un autre lieu, le voyage s'en charge déjà.
      if (window.location.pathname.startsWith('/marine')) monde.regarderHeure(0)
    },
    [],
  )

  const choisi = decalage > 0 ? Math.round((maintenant + decalage * HEURE) / MINUTE) * MINUTE : null
  const instant = choisi ?? maintenant
  const fin = maintenant + monde.horizon * HEURE
  const lecture = lireA(conditions, courbe, choisi)
  const { danger } = lecture

  /** Relâché, le temps se cale sur l'heure pleine : les chiffres sont alors ceux de la prévision. */
  const choisir = (t: number, lache = true) => {
    let cible = t
    if (lache) {
      cible = Math.round(t / HEURE) * HEURE
      if (cible > fin) cible -= HEURE
    }
    monde.regarderHeure(cible - maintenant < 5 * MINUTE ? 0 : (cible - maintenant) / HEURE)
  }

  useEffect(() => {
    if (!presente) return
    const auClavier = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' && !e.repeat) avance.current = true
      if (e.key === 'Escape' && detail) setDetail(false)
      else if (detail || occupe(e)) return
      else if (e.key === 'ArrowRight' && avance.current) choisir(instant + HEURE)
      else if (choisi !== null && e.key === 'ArrowLeft') choisir(instant - HEURE)
      else if (choisi !== null && e.key === 'Escape') monde.regarderHeure(0)
      // Flèche gauche maintenue : on s'arrête à maintenant, sans repartir à l'accueil dans l'élan.
      else if (!(e.key === 'ArrowLeft' && e.repeat)) return
      e.preventDefault()
    }
    // En capture : avant la coque, pour qui la flèche gauche ramène à l'accueil.
    window.addEventListener('keydown', auClavier, true)
    return () => window.removeEventListener('keydown', auClavier, true)
  })

  const aLaMolette = (e: WheelEvent) => {
    if (detail) return
    const suivant = decalage + (e.deltaY || e.deltaX) / 300
    monde.regarderHeure(suivant < 0.1 ? 0 : suivant)
  }

  return (
    <div className={styles.page} onWheel={aLaMolette}>
      <div className={styles.dessus} inert={detail} data-couvert={detail || undefined}>
        <Reponse
          conditions={conditions}
          plan={plan}
          danger={danger}
          nuit={lecture.nuit}
          choisi={choisi}
          maintenant={maintenant}
        />
        <Instruments conditions={conditions} lecture={lecture} />
        <Maree
          conditions={conditions}
          courbe={courbe}
          maintenant={maintenant}
          instant={instant}
          fin={fin}
          choisir={choisir}
        />
        <footer className={styles.pied}>
          <button
            type="button"
            className={styles.bouton}
            aria-expanded={detail}
            onClick={() => setDetail(true)}
          >
            Voir les 48 heures
          </button>
          <p>
            {conditions.perimees ? (
              <strong>Open-Meteo ne répond pas, relevé gardé de </strong>
            ) : (
              'Relevé Open-Meteo de '
            )}
            {quandReleve(ms(conditions.maintenant.instant), maintenant)}. Marées estimées, pas un document de
            navigation.
          </p>
        </footer>
      </div>
      <AnimatePresence>
        {detail && (
          <QuaranteHuit
            conditions={conditions}
            maintenant={maintenant}
            instant={instant}
            fin={fin}
            choisir={(t) => {
              setDetail(false)
              choisir(t)
            }}
            fermer={() => setDetail(false)}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

const quandReleve = (releve: number, maintenant: number) =>
  `${memeJour(releve, maintenant) ? '' : `${nomDuJour(releve, maintenant)}, `}${ecrireHeure(releve)}`

/** Peut-on y aller, quand, combien de temps : tout ce qu'il faut savoir d'un coup d'œil. */
function Reponse({
  conditions,
  plan,
  danger,
  nuit,
  choisi,
  maintenant,
}: {
  conditions: Conditions
  plan: ReturnType<typeof usePlan>
  danger: Niveau
  nuit: boolean
  choisi: number | null
  maintenant: number
}) {
  const creneau = plan?.creneau ?? null
  const { titre, detail } = titreMarine(conditions, creneau)
  const raisons = conditions.danger.raisons.map((r) => r.texte)
  const instant = choisi ?? maintenant
  // « Vas-y entre 11 h et 11 h 40 » se lit pour aujourd'hui : si c'est un autre jour, on le dit.
  const autreJour =
    danger === 'vert' && creneau && !memeJour(ms(creneau.debut), maintenant)
      ? `${majuscule(nomDuJour(ms(creneau.debut), maintenant))}. `
      : ''
  const pourquoi =
    choisi !== null
      ? nuit
        ? 'Il fait nuit à cette heure-là.'
        : ''
      : autreJour + (raisons.length ? `${raisons.join('. ')}.` : espacer(detail))
  const durees = plan?.durees
  return (
    <header className={styles.reponse}>
      <p className={styles.mot} role="status" data-encre="clair">
        <span className="sr-only">Danger </span>
        <span className={styles.fenetre}>
          <b key={danger} data-mots>
            {NOM[danger]}
          </b>
        </span>
      </p>
      <div className={styles.dit} data-encre="clair">
        <p className={styles.pavillon} data-niveau={danger}>
          <span>{PHRASE[danger]}</span>
        </p>
        <h2>
          {choisi === null
            ? espacer(titre)
            : `${majuscule(nomDuJour(choisi, maintenant))} à ${ecrireHeure(choisi)}`}
        </h2>
        <p className={styles.pourquoi}>
          {pourquoi && <span>{pourquoi} </span>}
          <span>
            {direFenetre(fenetreVerte(conditions.heures, instant, danger), danger, instant, maintenant)}
          </span>
        </p>
        <p className={styles.duree}>
          {durees &&
            (durees.conseille_min == null ? (
              <span>{durees.texte} </span>
            ) : (
              <span>
                Dans l’eau sans combinaison : <b>{durees.conseille_min}&nbsp;min</b>, {durees.maximum_min} au
                plus.{' '}
              </span>
            ))}
          <Link to="/marine/assistant">Préparer ma sortie</Link>
        </p>
      </div>
    </header>
  )
}

const entier = (v: number) => nombre(Math.round(v))
const dixieme = (v: number) => nombre(Math.round(v * 10) / 10)

function Instruments({
  conditions,
  lecture: l,
}: {
  conditions: Conditions
  lecture: ReturnType<typeof lireA>
}) {
  // Le prochain passage du jour à la nuit, ou l'inverse : les horaires complets sont dans les 48 heures.
  const bascule = conditions.soleil.flatMap((s) => [ms(s.lever), ms(s.coucher)]).find((t) => t > l.instant)
  const ciel = lireCodeMeteo(l.ciel)
  return (
    <section className={styles.instruments} aria-label="Instruments" data-encre="clair">
      <Instrument
        nom="Hauteur d’eau"
        valeur={l.hauteur}
        ecrire={dixieme}
        unite="m"
        note={l.tendance && TENDANCE[l.tendance]}
        complement={
          l.distance !== null &&
          (l.distance < 1
            ? 'L’eau au pied de la digue'
            : `≈ ${nombre(Math.round(l.distance / 10) * 10)} m de sable`)
        }
      />

      <Instrument
        nom={l.ventDe === null ? 'Vent' : `Vent de ${pointCardinal(l.ventDe)}`}
        valeur={l.vent}
        ecrire={entier}
        unite="km/h"
        marque={<RoseDesVents de={l.ventDe} kmh={l.vent} />}
        note={l.rafales !== null && <>Rafales {entier(l.rafales)}&nbsp;km/h</>}
        complement={l.vent !== null && `Force ${beaufort(l.vent)}`}
      />

      {/* La consigne d'eau froide est une donnée de sécurité : elle ne se replie jamais. */}
      <Instrument
        nom="Eau"
        valeur={l.eau}
        ecrire={dixieme}
        unite="°"
        note={l.eau !== null && (l.eau < 15 ? 'Sous 15° : entre lentement' : 'Au-dessus du seuil de choc')}
        complement={
          l.air === null
            ? 'Air inconnu'
            : `Air ${entier(l.air)}°${l.ressenti === null ? '' : `, ressenti ${entier(l.ressenti)}°`}`
        }
      />

      <Instrument
        nom="Vagues"
        valeur={l.vagues}
        ecrire={dixieme}
        unite="m"
        note={l.periode !== null && <>Période {entier(l.periode)}&nbsp;s</>}
        complement={
          l.houle !== null && (
            <>
              Houle {dixieme(l.houle)}&nbsp;m <Fleche degres={l.vaguesDe} taille={17} />
            </>
          )
        }
      />

      <Instrument
        nom="Courant"
        valeur={l.courant}
        ecrire={dixieme}
        unite="km/h"
        note={
          l.courantVers !== null && (
            <>
              Vers {pointCardinal(l.courantVers)}{' '}
              <Fleche degres={l.courantVers} provenance={false} taille={17} />
            </>
          )
        }
      />

      <Instrument
        nom={ciel.libelle}
        image={<IconeMeteo code={l.ciel} taille={54} />}
        note={
          bascule !== undefined && (
            <>
              {l.nuit ? 'Jour' : 'Nuit'} à {ecrireHeure(bascule)}
            </>
          )
        }
        complement={l.nuages !== null && <>{entier(l.nuages)}&nbsp;% de nuages</>}
      />
    </section>
  )
}

/**
 * Un grand chiffre, son nom, une ligne. Le complément se déplie quand on touche le nom : sa place est déjà
 * comptée sous la ligne, rien ne bouge autour.
 */
function Instrument({
  nom,
  valeur = null,
  ecrire = entier,
  unite = '',
  marque,
  image,
  note,
  complement,
}: {
  nom: string
  valeur?: number | null
  ecrire?: (v: number) => string
  unite?: string
  marque?: ReactNode
  /** Un dessin à la place du chiffre : le ciel. */
  image?: ReactNode
  note?: ReactNode
  complement?: ReactNode
}) {
  const [deplie, setDeplie] = useState(false)
  const id = useId()
  return (
    <article className={styles.instrument} data-marque={marque ? true : undefined}>
      {marque}
      <h3>
        {complement ? (
          <button
            type="button"
            className={styles.nom}
            aria-expanded={deplie}
            aria-controls={id}
            onClick={() => setDeplie(!deplie)}
          >
            {nom}
          </button>
        ) : (
          nom
        )}
      </h3>
      <p className={styles.valeur}>
        {image ??
          (valeur === null ? (
            '—'
          ) : (
            <>
              <Compteur valeur={valeur} ecrire={ecrire} duree={450} />
              {unite === '°' ? '' : '\u00a0'}
              {unite}
            </>
          ))}
      </p>
      <div className={styles.notes}>
        {note && <p>{note}</p>}
        {complement && (
          <p id={id} className={styles.complement} hidden={!deplie}>
            {complement}
          </p>
        )}
      </div>
    </article>
  )
}
