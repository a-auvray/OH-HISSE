import { type FormEvent, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router'

import type { EtatDuJour } from '../../../api/types'
import { heuresRestantes, kg, nombre } from '../../../commun/format'
import { noterEcart, noterNuit, peser, useEtatDuJour } from '../../../espaces/vie-courante/etat'
import { musclesEnCours } from '../../../espaces/vie-courante/muscles'
import { MusclesFatigues } from '../../../espaces/vie-courante/MusclesFatigues'
import { SemaineDeNuits } from '../../../espaces/vie-courante/SemaineDeNuits'
import { useTheme } from '../../contexte'
import { hisse } from '../monde/lumiere'
import { monde } from '../monde/monde'
import { Compteur } from '../pieces/Compteur'
import styles from './Aujourdhui.module.css'
import type { Place } from './ciel'
import { SaisieNuit } from './SaisieNuit'
import { useCiel } from './useCiel'

const QUAND = new Intl.DateTimeFormat('fr-FR', {
  weekday: 'long',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Europe/Paris',
})

const VERDICTS = {
  oui: 'Ce soir, t’as le droit.',
  petit: 'Un petit écart, oui.',
  non: 'Pas cette fois.',
} as const

/** Le temps que met l'anneau à se fermer jusqu'à ta récupération. */
const MONTEE = 1500

/**
 * Vie courante au Large : on est monté dans le ciel. L'anneau autour de la lune (ou du soleil) est la
 * récupération, son chiffre remplit l'écran ; dessous, posés sur les nuages, la nuit, le poids et l'écart.
 * Une seule encre pour toute la page, choisie par le monde d'après la lumière derrière elle.
 */
export function AujourdhuiLarge() {
  const [etat, recharger] = useEtatDuJour()
  const place = useCiel()

  if (etat.etat === 'chargement')
    return (
      <p className={styles.attente} data-encre="clair">
        Un instant…
      </p>
    )
  if (etat.etat === 'erreur')
    return (
      <p className={styles.attente} role="alert" data-encre="clair">
        {etat.message}
      </p>
    )
  const e = etat.valeur

  return (
    <div className={styles.page} data-encre="clair">
      <Recuperation recuperation={e.recuperation} place={place} />
      <Sommeil etat={e} apresSaisie={recharger} />
      <Poids poids={e.poids} apresSaisie={recharger} />
      <Ecart verdict={e.cheat_meal} apresEcart={recharger} />
    </div>
  )
}

/** Le serveur écrit des espaces ordinaires : un « : » ne doit pas commencer une ligne. */
const insecable = (texte: string) => texte.replace(/ ([:;!?%])/g, '\u00a0$1')

/** Jamais « 100 % » tant qu'il reste une heure à attendre. */
const pourcent = (part: number) => (part >= 1 ? 100 : Math.min(99, Math.round(part * 100)))

function Recuperation({
  recuperation: r,
  place,
}: {
  recuperation: EtatDuJour['recuperation']
  place: Place
}) {
  const { chiffre, arc, boule } = useMontee(r.progression)
  // Tout est prêt : une phrase suffit. Sinon, le détail a sa place au milieu du ciel.
  const fatigues = musclesEnCours(r.muscles).length > 0

  const baignade = r.recup_active_conseillee && (
    <Link to="/marine/assistant" className={styles.lien}>
      Une baignade courte t’aiderait&nbsp;: l’assistant de sortie <i aria-hidden="true">→</i>
    </Link>
  )

  return (
    <>
      <svg
        className={styles.anneau}
        style={{ ['--x' as string]: place.x, ['--y' as string]: place.y }}
        data-astre={place.astre || undefined}
        viewBox="-50 -50 100 100"
        aria-hidden="true"
        data-k=".8"
      >
        <circle r="46" />
        <circle
          ref={arc}
          r="46"
          pathLength={1}
          transform="rotate(-90)"
          strokeDasharray={`${r.progression} 2`}
        />
        <g ref={boule} transform={`rotate(${r.progression * 360})`}>
          <circle cy="-46" r="3" />
        </g>
      </svg>
      <section className={styles.recup} aria-labelledby="large-recup" data-k="1.45">
        <h2 id="large-recup" className="sr-only">
          Récupération
        </h2>
        <p
          className={styles.geant}
          role="img"
          aria-label={`Récupération à ${Math.round(r.progression * 100)} %`}
        >
          <span className={styles.fenetre}>
            <b>
              {r.recupere ? (
                'Prêt'
              ) : (
                <>
                  <span ref={chiffre}>{pourcent(r.progression)}</span>
                  <small> %</small>
                </>
              )}
            </b>
          </span>
        </p>
        <div className={styles.dit}>
          {!r.recupere && (
            <p className={styles.reste}>
              <b>{heuresRestantes(r.restant_h)} h</b> <span>restantes</span>
            </p>
          )}
          <p className={styles.phrase}>
            {r.recupere
              ? 'Tu es récupéré : la prochaine séance peut être intense.'
              : `Prochain effort intense conseillé ${r.fin ? QUAND.format(new Date(r.fin)) : 'bientôt'}.`}
          </p>
          {r.raisons.length > 0 && (
            <ul className={styles.raisons}>
              {r.raisons.map((raison) => (
                <li key={raison}>{insecable(raison)}</li>
              ))}
            </ul>
          )}
          {!fatigues && <MusclesFatigues recuperation={r} />}
          {!fatigues && baignade}
        </div>
      </section>
      {fatigues && (
        <section className={styles.muscles} aria-label="Muscles" data-k="1.2">
          <MusclesFatigues recuperation={r} />
          {baignade}
        </section>
      )}
    </>
  )
}

/**
 * L'anneau se ferme en deux élans, de zéro à la récupération du jour, et le chiffre monte avec lui : on voit
 * que c'est la même chose. Rend de quoi accrocher le chiffre, l'arc et la boule qui le termine.
 */
function useMontee(part: number) {
  const { animation } = useTheme()
  const chiffre = useRef<HTMLSpanElement>(null)
  const arc = useRef<SVGCircleElement>(null)
  const boule = useRef<SVGGElement>(null)
  // Le monde peint un anneau à lui, toujours sur l'astre, même bas derrière le texte : ici, la page a le sien.
  useEffect(() => monde.donnerRecuperation(0), [])
  useLayoutEffect(() => {
    const poser = (vu: number) => {
      arc.current?.setAttribute('stroke-dasharray', `${vu} 2`)
      boule.current?.setAttribute('transform', `rotate(${vu * 360})`)
      if (chiffre.current) chiffre.current.textContent = String(pourcent(vu))
    }
    if (animation !== 'cinema') return poser(part)
    let image = 0
    let debut = 0
    const pas = (n: number) => {
      debut ||= n
      const t = Math.min(1, (n - debut) / MONTEE)
      poser(t >= 1 ? part : Math.min(1, part * hisse(t)))
      if (t < 1) image = requestAnimationFrame(pas)
    }
    image = requestAnimationFrame(pas)
    return () => {
      cancelAnimationFrame(image)
      poser(part)
    }
  }, [part, animation])
  return { chiffre, arc, boule }
}

function Sommeil({ etat, apresSaisie }: { etat: EtatDuJour; apresSaisie: () => void }) {
  const s = etat.sommeil
  const connue = s.moyenne_h !== null && s.moyenne_h !== undefined
  return (
    <section className={styles.sommeil} aria-labelledby="large-nuit" data-k="1.3">
      <div className={styles.nuit}>
        <h2 id="large-nuit" className={styles.titre}>
          Cette nuit
        </h2>
        <SaisieNuit
          derniere={s.derniere_nuit_h ?? null}
          noter={async (heures, qualite) => {
            const message = await noterNuit(heures, qualite)
            if (!message) apresSaisie()
            return message
          }}
        />
        <p className={styles.texte}>
          {connue
            ? `Moyenne sur 7 jours : ${nombre(s.moyenne_h as number)} h (${s.nuits_comptees} nuit${s.nuits_comptees > 1 ? 's' : ''})`
            : 'Pas encore de nuit notée cette semaine.'}
          <br />
          <Link to="/vie-courante/sommeil" className={styles.lien}>
            La tendance <i aria-hidden="true">→</i>
          </Link>
        </p>
      </div>
      <div className={styles.semaine}>
        <SemaineDeNuits instant={etat.instant} />
      </div>
    </section>
  )
}

function Poids({ poids: p, apresSaisie }: { poids: EtatDuJour['poids']; apresSaisie: () => void }) {
  const [valeur, setValeur] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)

  async function enregistrer(evenement: FormEvent) {
    evenement.preventDefault()
    const message = await peser(valeur)
    setErreur(message)
    if (message) return
    setValeur('')
    apresSaisie()
  }

  return (
    <section className={styles.poids} aria-labelledby="large-poids" data-k="1.3">
      <h2 id="large-poids" className={styles.titre}>
        Poids du corps
      </h2>
      <p className={styles.chiffre}>
        {p ? <Compteur valeur={p.kg} ecrire={(v) => kg(v, 1)} /> : <span>—</span>}
      </p>
      <p className={styles.texte}>
        {p
          ? p.a_jour
            ? 'Moyenne des pesées des trois dernières semaines.'
            : 'Dernière pesée de plus de trois semaines : non mise à jour.'
          : 'Le 1RM et les charges en ont besoin : une pesée par semaine, le lundi matin à jeun.'}
      </p>
      <form className={styles.pesee} onSubmit={enregistrer}>
        <label className={styles.champ}>
          <span className="sr-only">Poids du jour en kg</span>
          <input
            inputMode="decimal"
            placeholder="75,0"
            value={valeur}
            onChange={(ev) => setValeur(ev.target.value)}
            required
          />
          <span>kg</span>
        </label>
        <button type="submit" className={styles.bouton}>
          Peser
        </button>
      </form>
      {erreur && (
        <p className={styles.erreur} role="alert">
          {erreur}
        </p>
      )}
    </section>
  )
}

function Ecart({ verdict: v, apresEcart }: { verdict: EtatDuJour['cheat_meal']; apresEcart: () => void }) {
  const [enCours, setEnCours] = useState(false)
  const monte = useRef(true)
  useEffect(() => {
    monte.current = true
    return () => {
      monte.current = false
    }
  }, [])

  async function noter() {
    setEnCours(true)
    await noterEcart()
    if (!monte.current) return
    setEnCours(false)
    apresEcart()
  }

  return (
    <section className={styles.ecart} aria-labelledby="large-ecart" data-k="1.5">
      <h2 id="large-ecart" className={styles.titre}>
        Écart mérité ?
      </h2>
      <p className={styles.verdict} key={v.verdict}>
        {VERDICTS[v.verdict]}
      </p>
      <p className={styles.points}>
        <span className={styles.fanions} role="img" aria-label={`${v.points} points`}>
          {[1, 2, 3, 4].map((n) => (
            <i
              key={n}
              data-gagne={n <= v.points || undefined}
              style={{ ['--rang' as string]: n }}
              aria-hidden="true"
            />
          ))}
        </span>
        <span>
          <strong>{nombre(v.points)}</strong> point{Math.abs(v.points) > 1 ? 's' : ''} sur 4
        </span>
      </p>
      <p className={styles.texte}>{insecable(v.phrase)}</p>
      {v.details.length > 0 && (
        <ul className={styles.raisons}>
          {v.details.map((d, i) => (
            <li key={`${i}-${d}`}>{insecable(d)}</li>
          ))}
        </ul>
      )}
      <button type="button" className={styles.bouton} onClick={() => void noter()} disabled={enCours}>
        J’ai pris mon écart aujourd’hui
      </button>
    </section>
  )
}
