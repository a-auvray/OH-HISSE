import { type PointerEvent as PointerReact, useEffect, useLayoutEffect, useRef } from 'react'
import { Link, useNavigate } from 'react-router'

import { type DonneesBriefing, useBriefing } from '../../accueil/useBriefing'
import { chargeSansUnite, nombre } from '../../commun/format'
import type { IdEspace } from '../../espaces/espaces'
import { nomCourt } from './lecture'
import { SEANCE_DU_JOUR } from '../../espaces/streetlifting/onglets'
import { TYPES_SEANCE } from '../../espaces/streetlifting/types'
import styles from './Accueil.module.css'
import { monde, PLACES } from './monde/monde'
import { useDecalage, useMonde } from './monde/useMonde'

const DATE = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
const HEURE = new Intl.DateTimeFormat('fr-FR', { hour: 'numeric', minute: '2-digit' })
const FEUX = { vert: 'Vert', rouge: 'Rouge', noir: 'Noir' } as const
const CAP = {
  ArrowUp: 'vie-courante',
  ArrowLeft: 'streetlifting',
  ArrowRight: 'marine',
  ArrowDown: 'objectifs',
} as const
/** Part de l'écran à tirer pour larguer les amarres. */
const TIRER = 0.16

const heure = (d: Date) => HEURE.format(d).replace(':', ' h ')

/**
 * L'accueil du Large : la prochaine séance en grandes lettres posées sur l'horizon, et quatre caps.
 * On y va d'un clic, d'une flèche, ou en attrapant le paysage pour le tirer. La molette fait avancer
 * la journée : le ciel, la marée et le danger suivent la prévision.
 */
export function AccueilLarge() {
  useMonde('accueil')
  const naviguer = useNavigate()
  const { donnees, peutSeDeconnecter, seDeconnecter } = useBriefing()
  const decalage = useDecalage()
  const instant = new Date(monde.instant)
  const titre = useRef<HTMLSpanElement>(null)
  const prise = useRef<{ x: number; y: number; tire: boolean } | null>(null)

  const seance = donnees?.seance
  const mer = donnees?.mer ?? null
  useEffect(() => monde.donnerMeteo(mer), [mer])

  const lignes = (seance?.propositions ?? []).slice(0, 3)
  const cle = lignes.map((p) => `${p.exercice}${p.series}${p.reps}${p.lest_kg}`).join()
  useLayoutEffect(() => {
    const el = titre.current
    if (!el) return
    const ajuster = () => {
      el.style.setProperty('--taille', '1')
      const u = Math.min(window.innerWidth / 1920, window.innerHeight / 940)
      const large = Math.max(
        1,
        ...[...el.querySelectorAll<HTMLElement>('[data-ligne]')].map((l) => l.scrollWidth),
      )
      el.style.setProperty('--taille', String(Math.min(1, (1310 * u) / large)))
      monde.poserTitre([...el.querySelectorAll<HTMLElement>('[data-ligne]')])
    }
    ajuster()
    void document.fonts?.ready.then(ajuster)
    window.addEventListener('resize', ajuster)
    return () => {
      window.removeEventListener('resize', ajuster)
      monde.poserTitre([])
    }
  }, [cle])

  useEffect(() => {
    const auClavier = (e: KeyboardEvent) => {
      if (
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        (e.target as HTMLElement).closest?.('input, [role="radiogroup"]')
      )
        return
      const cap = CAP[e.key as keyof typeof CAP] as IdEspace | undefined
      if (cap) {
        e.preventDefault()
        void naviguer(`/${cap}`)
      } else if (e.key === 'Escape') monde.regarderHeure(0)
    }
    window.addEventListener('keydown', auClavier)
    return () => window.removeEventListener('keydown', auClavier)
  }, [naviguer])

  const pencher = (espace: IdEspace | null) => () => {
    const [x, y] = espace ? PLACES[espace] : [0, 0]
    monde.pencher(x * 0.035, y * 0.045)
  }
  const tirer = (e: PointerReact) => {
    const p = prise.current
    if (!p) return
    const dx = (e.clientX - p.x) / window.innerWidth
    const dy = (e.clientY - p.y) / window.innerHeight
    if (!p.tire && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 8) return
    if (!p.tire) (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    p.tire = true
    // On tire le paysage : la caméra va à l'opposé de la main, dans une seule direction.
    if (Math.abs(dx) > Math.abs(dy)) monde.pencher(-dx * 1.1, 0)
    else monde.pencher(0, dy * 1.1)
  }
  const lacher = (e: PointerReact) => {
    const p = prise.current
    prise.current = null
    if (!p?.tire) return
    const dx = (e.clientX - p.x) / window.innerWidth
    const dy = (e.clientY - p.y) / window.innerHeight
    if (Math.max(Math.abs(dx), Math.abs(dy)) < TIRER) return monde.pencher(0, 0)
    const cap =
      Math.abs(dx) > Math.abs(dy)
        ? dx > 0
          ? 'streetlifting'
          : 'marine'
        : dy > 0
          ? 'vie-courante'
          : 'objectifs'
    void naviguer(`/${cap}`)
  }

  const type = seance?.type_seance ?? 'force'
  return (
    <main
      className={styles.accueil}
      data-accueil
      onPointerDown={(e) => {
        if (e.button === 0 && e.pointerType !== 'touch')
          prise.current = { x: e.clientX, y: e.clientY, tire: false }
      }}
      onPointerMove={tirer}
      onPointerUp={lacher}
      onPointerCancel={() => {
        prise.current = null
        monde.pencher(0, 0)
      }}
      onDragStart={(e) => e.preventDefault()}
      onWheel={(e) => monde.regarderHeure(decalage + e.deltaY / 400)}
    >
      <p className={styles.marque} data-k=".7" data-encre="clair">
        Oh Hisse&nbsp;!
      </p>
      <div className={styles.quand} data-k=".7" data-encre="clair">
        <b>{heure(instant)}</b>
        <span>{DATE.format(instant)}</span>
        {peutSeDeconnecter && (
          <button type="button" onClick={seDeconnecter}>
            Se déconnecter
          </button>
        )}
      </div>

      <Recuperation donnees={donnees} decalage={decalage} survol={pencher} />

      <Link
        to={seance?.bloc ? SEANCE_DU_JOUR : '/streetlifting/saisie'}
        className={styles.heros}
        data-k="1.15"
        data-encre="clair"
      >
        {seance?.bloc ? (
          <>
            <span className={styles.quoi}>
              <span className={styles.pavillon} data-type={type}>
                {TYPES_SEANCE[type]}
              </span>
              <span>{jourDeSeance(seance.prevue_le)}</span>
            </span>
            <span className={styles.titre} ref={titre}>
              {lignes.map((p, i) => (
                <span className={styles.ligne} data-ligne key={`${p.exercice_id}-${i}`}>
                  <b data-mots>
                    {nomCourt(p.exercice)} {p.series}×{p.reps}
                  </b>
                  <span className={styles.charge}>
                    <b>
                      {p.lest_kg === null
                        ? 'à choisir'
                        : p.lest_kg === 0 && !p.charge_externe
                          ? 'poids du corps'
                          : `${chargeSansUnite(p.lest_kg, p.charge_externe)} kg`}
                    </b>
                    <i>effort {nombre(p.rpe_cible)} sur 10</i>
                  </span>
                </span>
              ))}
            </span>
          </>
        ) : (
          donnees && (
            <span className={styles.titre} ref={titre}>
              <span className={styles.ligne} data-ligne>
                <b data-mots>Rien de prévu</b>
              </span>
            </span>
          )
        )}
      </Link>

      <Link
        to="/streetlifting"
        className={`${styles.cap} ${styles.streetlifting}`}
        data-k="1.5"
        data-encre="clair"
        onPointerEnter={pencher('streetlifting')}
        onPointerLeave={pencher(null)}
      >
        <span className={styles.ou}>
          <kbd aria-hidden="true">←</kbd> Streetlifting
        </span>
        <b>{seance?.a_rattraper?.length ? `${seance.a_rattraper.length} à rattraper` : 'Calendrier'}</b>
      </Link>
      <Objectif donnees={donnees} survol={pencher} />
      <Mer donnees={donnees} instant={instant} survol={pencher} />
    </main>
  )
}

type Survol = (espace: IdEspace | null) => () => void

function jourDeSeance(iso: string | null | undefined): string {
  if (!iso) return 'Prochaine séance'
  const jour = new Date(`${iso}T12:00:00`)
  const ecart = Math.round((jour.getTime() - new Date().setHours(12, 0, 0, 0)) / 864e5)
  const nom = DATE.format(jour)
  const quand =
    ecart === 0 ? 'aujourd’hui' : ecart === 1 ? 'demain' : ecart > 1 ? `dans ${ecart} jours` : 'en retard'
  return `${nom.charAt(0).toUpperCase()}${nom.slice(1)}, ${quand}`
}

function Recuperation({
  donnees,
  decalage,
  survol,
}: {
  donnees: DonneesBriefing | null
  decalage: number
  survol: Survol
}) {
  const r = donnees?.vie?.recuperation
  const restant = r ? Math.max(0, r.restant_h - decalage) : 0
  const part = !r ? null : restant <= 0 ? 1 : r.total_h ? 1 - restant / r.total_h : r.progression
  useEffect(() => {
    if (part !== null) monde.donnerRecuperation(part)
  }, [part])
  return (
    <Link
      to="/vie-courante"
      className={`${styles.cap} ${styles.vie}`}
      data-k=".55"
      data-encre="clair"
      onPointerEnter={survol('vie-courante')}
      onPointerLeave={survol(null)}
    >
      <b>{part === null ? '—' : `${part >= 1 ? 100 : Math.min(99, Math.round(part * 100))} %`}</b>
      <span className={styles.ou}>
        Vie courante <kbd aria-hidden="true">↑</kbd>
      </span>
      <span className={styles.detail}>
        {part === null
          ? 'Récupération'
          : part >= 1
            ? 'Pleine forme'
            : `Pleine forme à ${heure(new Date(Date.now() + (r?.restant_h ?? 0) * 36e5))}`}
      </span>
    </Link>
  )
}

function Objectif({ donnees, survol }: { donnees: DonneesBriefing | null; survol: Survol }) {
  const o =
    donnees?.objectifs.find((x) => x.principal && x.statut === 'en_cours') ??
    donnees?.objectifs.find((x) => x.statut === 'en_cours')
  const actuel = o?.progression?.e1rm_lest_kg ?? null
  return (
    <Link
      to="/objectifs"
      className={`${styles.cap} ${styles.objectif}`}
      data-k="1.5"
      data-encre="clair"
      onPointerEnter={survol('objectifs')}
      onPointerLeave={survol(null)}
    >
      <span className={styles.ou}>
        <kbd aria-hidden="true">↓</kbd> Objectifs
      </span>
      <span className={styles.rang}>
        <b>{o ? `J−${o.jours_restants}` : 'Fixe un cap'}</b>
        {o && <span className={styles.detail}>{o.titre}</span>}
      </span>
      {o && actuel !== null && (
        <>
          <span className={styles.jauge}>
            <i style={{ ['--p' as string]: Math.min(1, actuel / o.valeur_cible_kg) }} />
          </span>
          <span className={styles.bornes}>
            <span>{nombre(actuel)} kg aujourd’hui</span>
            <span>{nombre(o.valeur_cible_kg)} kg</span>
          </span>
        </>
      )}
    </Link>
  )
}

function Mer({
  donnees,
  instant,
  survol,
}: {
  donnees: DonneesBriefing | null
  instant: Date
  survol: Survol
}) {
  const mer = donnees?.mer
  const h = mer ? monde.prevision(instant.getTime()) : null
  const niveau = monde.decalageChoisi === 0 ? mer?.danger.niveau : h?.danger
  const pleine = mer?.marees.find((m) => m.type === 'PM' && new Date(m.instant) > instant)
  return (
    <Link
      to="/marine"
      className={`${styles.cap} ${styles.marine}`}
      data-k="1.5"
      data-encre="clair"
      onPointerEnter={survol('marine')}
      onPointerLeave={survol(null)}
    >
      <span className={styles.ou}>
        Marine <kbd aria-hidden="true">→</kbd>
      </span>
      <b>
        <span className={styles.feu} data-niveau={niveau ?? 'inconnu'} />
        {niveau ? FEUX[niveau] : 'Pas de météo'}
      </b>
      {h && (
        <span className={styles.detail}>
          Vent {nombre(Math.round(h.vent_kmh ?? 0))} km/h, eau {nombre(h.eau_c ?? 0)}°
          {pleine && (
            <>
              <br />
              Pleine mer à {heure(new Date(pleine.instant))}
              {pleine.coefficient ? `, coefficient ${pleine.coefficient}` : ''}
            </>
          )}
        </span>
      )}
    </Link>
  )
}
