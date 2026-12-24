import { motion } from 'motion/react'
import { Fragment, type ReactNode, useEffect, useRef } from 'react'

import type { Conditions } from '../../../api/types'
import { nombre } from '../../../commun/format'
import { Fleche, IconeMeteo } from '../../../espaces/marine/Icones'
import { pointCardinal } from '../../../espaces/marine/lecture'
import { useTheme } from '../../contexte'
import styles from './QuaranteHuit.module.css'
import { ecrireDuree, ecrireHeure, HEURE, memeJour, ms, nomDuJour } from './temps'

type Ligne = Conditions['heures'][number]

const JOUR = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', timeZone: 'Europe/Paris' })
const COURT = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', timeZone: 'Europe/Paris' })
const majuscule = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
const ecrire = (v: number | null | undefined, chiffres = 0) =>
  v === null || v === undefined ? '—' : nombre(Number(v.toFixed(chiffres)))

/** Un nombre et la flèche qui dit vers où ça pousse. */
function Cap({
  degres,
  provenance = true,
  children,
}: {
  degres: number | null | undefined
  provenance?: boolean
  children: ReactNode
}) {
  return (
    <span
      className={styles.cap}
      title={degres == null ? undefined : `${provenance ? 'de' : 'vers'} ${pointCardinal(degres)}`}
    >
      <Fleche degres={degres} provenance={provenance} taille={14} />
      {children}
    </span>
  )
}

/** Les mesures heure par heure. */
const MESURES: readonly { nom: string; unite?: string; lire: (l: Ligne) => ReactNode }[] = [
  { nom: 'Ciel', lire: (l) => <IconeMeteo code={l.code_meteo} taille={24} /> },
  {
    nom: 'Vent',
    unite: 'km/h',
    lire: (l) => <Cap degres={l.vent_direction_deg}>{ecrire(l.vent_kmh)}</Cap>,
  },
  { nom: 'Rafales', unite: 'km/h', lire: (l) => ecrire(l.rafales_kmh) },
  { nom: 'Vagues', unite: 'm', lire: (l) => ecrire(l.vagues_m, 1) },
  {
    nom: 'Courant',
    unite: 'km/h',
    lire: (l) => (
      <Cap degres={l.courant_direction_deg} provenance={false}>
        {ecrire(l.courant_kmh, 1)}
      </Cap>
    ),
  },
  { nom: 'Eau', unite: '°C', lire: (l) => ecrire(l.eau_c, 1) },
  { nom: 'Air', unite: '°C', lire: (l) => ecrire(l.air_c) },
  { nom: 'Risque de pluie', unite: '%', lire: (l) => ecrire(l.pluie_pct) },
  { nom: 'Hauteur d’eau', unite: 'm', lire: (l) => ecrire(l.hauteur_eau_m, 1) },
  { nom: 'Sable jusqu’à l’eau', unite: 'm', lire: (l) => ecrire(l.distance_eau_m) },
]

interface Props {
  conditions: Conditions
  maintenant: number
  instant: number
  /** Jusqu'où le monde peut aller : au-delà, l'heure se lit mais ne se choisit pas. */
  fin: number
  choisir: (instant: number) => void
  fermer: () => void
}

/**
 * Le détail des 48 heures, qui monte comme une marée et recouvre la page : deux jours l'un sous l'autre,
 * puis l'annuaire des marées. Une heure choisie ici fait redescendre l'eau et y emmène le monde.
 */
export function QuaranteHuit({ conditions, maintenant, instant, fin, choisir, fermer }: Props) {
  const cinema = useTheme().animation === 'cinema'
  const bouton = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    // Le clavier entre dans le panneau, et revient d'où il vient à la fermeture.
    const avant = document.activeElement as HTMLElement | null
    bouton.current?.focus({ preventScroll: true })
    return () => avant?.focus?.({ preventScroll: true })
  }, [])

  const tranches = [conditions.heures.slice(0, 24), conditions.heures.slice(24)].filter((t) => t.length > 0)
  const enCours = (l: Ligne) => (instant >= ms(l.instant) && instant < ms(l.instant) + HEURE) || undefined
  return (
    <motion.section
      className={styles.panneau}
      role="dialog"
      aria-label="Les 48 heures"
      initial={cinema ? { y: '100%' } : { opacity: 0 }}
      animate={cinema ? { y: 0 } : { opacity: 1 }}
      exit={cinema ? { y: '104%' } : { opacity: 0 }}
      transition={{ duration: cinema ? 0.75 : 0.2, ease: [0.16, 1, 0.3, 1] }}
    >
      <svg className={styles.vague} viewBox="0 0 2400 40" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 26C150 26 150 10 300 10S450 26 600 26S750 10 900 10S1050 26 1200 26S1350 10 1500 10S1650 26 1800 26S1950 10 2100 10S2250 26 2400 26V40H0Z" />
      </svg>
      <div className={styles.dedans}>
        <header className={styles.tete}>
          <h3>48 heures</h3>
          <button type="button" ref={bouton} onClick={fermer}>
            Fermer <kbd aria-hidden="true">Échap</kbd>
          </button>
        </header>

        <div className={styles.table}>
          <table>
            <caption className="sr-only">La mer heure par heure, pendant 48 heures</caption>
            {tranches.map((lignes, i) => (
              <Fragment key={lignes[0]!.instant}>
                <thead>
                  <tr>
                    <th scope="col" className={styles.jour}>
                      {majuscule(JOUR.format(ms(lignes[0]!.instant)))}
                    </th>
                    {lignes.map((l) => (
                      <Heure
                        key={l.instant}
                        ligne={l}
                        maintenant={maintenant}
                        choisie={enCours(l)}
                        choisir={ms(l.instant) <= fin ? choisir : null}
                      />
                    ))}
                  </tr>
                </thead>
                <tbody data-suite={i === 0 || undefined}>
                  {MESURES.map((m) => (
                    <tr key={m.nom}>
                      <th scope="row">
                        {m.nom} {m.unite && <span>{m.unite}</span>}
                      </th>
                      {lignes.map((l) => (
                        <td key={l.instant} data-choisie={enCours(l)}>
                          {m.lire(l)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </Fragment>
            ))}
          </table>
        </div>

        <section className={styles.annuaire} aria-label="Marées et soleil des prochains jours">
          {conditions.soleil.map((s) => (
            <div key={s.lever}>
              <h4>{majuscule(JOUR.format(ms(s.lever)))}</h4>
              <ul>
                {conditions.marees
                  .filter((m) => memeJour(ms(m.instant), ms(s.lever)))
                  .map((m) => (
                    <li key={m.instant}>
                      <b>{ecrireHeure(ms(m.instant))}</b> {m.type === 'PM' ? 'pleine mer' : 'basse mer'},{' '}
                      {nombre(m.hauteur_m)}&nbsp;m
                      {m.coefficient ? `, coefficient ${m.coefficient}` : ''}
                    </li>
                  ))}
              </ul>
              <p>
                Soleil de {ecrireHeure(ms(s.lever))} à {ecrireHeure(ms(s.coucher))},{' '}
                {ecrireDuree(ms(s.coucher) - ms(s.lever))} de jour
              </p>
            </div>
          ))}
        </section>

        <p className={styles.source}>
          {conditions.perimees && <strong>Données en cache : Open-Meteo ne répond pas. </strong>}
          Sources : {conditions.source.split(' · ').join(', ')}. Horaires de marée arrondis : estimation, pas un
          document de navigation.
        </p>
      </div>
    </motion.section>
  )
}

/** L'en-tête d'une heure : son danger en couleur, et de quoi y emmener le monde. */
function Heure({
  ligne,
  maintenant,
  choisie,
  choisir,
}: {
  ligne: Ligne
  maintenant: number
  choisie: true | undefined
  choisir: ((instant: number) => void) | null
}) {
  const t = ms(ligne.instant)
  const nom = `${nomDuJour(t, maintenant)} à ${ecrireHeure(t)}, danger ${ligne.danger}`
  const creneau = (
    <>
      <span aria-hidden="true">{/^0/.test(ecrireHeure(t)) ? COURT.format(t) : ecrireHeure(t)}</span>
      <i data-niveau={ligne.danger} />
    </>
  )
  return (
    <th scope="col" data-choisie={choisie}>
      {choisir ? (
        <button type="button" onClick={() => choisir(t)} aria-label={nom} title={`Regarder ${nom}`}>
          {creneau}
        </button>
      ) : (
        <span className={styles.heure} title={nom}>
          {creneau}
          <span className="sr-only">{nom}</span>
        </span>
      )}
    </th>
  )
}
