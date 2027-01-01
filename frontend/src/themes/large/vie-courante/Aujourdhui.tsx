import { type FormEvent, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router'

import type { EtatDuJour } from '../../../api/types'
import { Depliant } from '../../../commun/Depliant'
import { heuresRestantes, kg, nombre } from '../../../commun/format'
import { noterEcart, noterNuit, peser, useEtatDuJour } from '../../../espaces/vie-courante/etat'
import { bilanMuscles, finDeRecuperation, regleMuscles } from '../../../espaces/vie-courante/muscles'
import { MusclesFatigues } from '../../../espaces/vie-courante/MusclesFatigues'
import { SemaineDeNuits } from '../../../espaces/vie-courante/SemaineDeNuits'
import { useTheme } from '../../contexte'
import { hisse } from '../monde/lumiere'
import { Compteur } from '../pieces/Compteur'
import { Filin } from '../pieces/Filin'
import styles from './Aujourdhui.module.css'
import { SaisieNuit } from './SaisieNuit'
import { useCiel } from './useCiel'

const VERDICTS = {
  oui: 'Ce soir, t’as le droit.',
  petit: 'Un petit écart, oui.',
  non: 'Pas cette fois.',
} as const

/** Le temps que met le chiffre à monter jusqu'à ta récupération. */
const MONTEE = 1500

/**
 * Vie courante au Large : on est monté dans le ciel. La réponse du jour remplit l'écran, avec ce qui la
 * freine à côté ; dessous, posés sur l'eau et alignés, la nuit, le poids et l'écart.
 * Le ciel a son encre, et chaque bloc posé sur l'eau la sienne : le monde les choisit d'après la lumière derrière eux.
 */
export function AujourdhuiLarge() {
  const [etat, recharger] = useEtatDuJour()
  useCiel()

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
      <Recuperation recuperation={e.recuperation} />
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

function Recuperation({ recuperation: r }: { recuperation: EtatDuJour['recuperation'] }) {
  const chiffre = useMontee(r.progression)
  const bilan = bilanMuscles(r)
  const regle = bilan ? regleMuscles(bilan) : ''

  return (
    <>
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
        <p className={styles.reponse}>
          {r.recupere ? 'Ta prochaine séance peut être' : 'Prochain effort intense'}{' '}
          <strong>{r.recupere ? 'intense' : finDeRecuperation(r.fin)}</strong>
        </p>
      </section>
      <section className={styles.freins} aria-label="Ce qui freine" data-k="1.2">
        <MusclesFatigues recuperation={r} regle={false} />
        {r.recup_active_conseillee && (
          <Link to="/marine/assistant" className={styles.lien}>
            Une baignade courte t’aiderait <i aria-hidden="true">→</i>
          </Link>
        )}
        {(r.raisons.length > 0 || !r.recupere) && (
          <Depliant titre="Pourquoi" className={styles.pourquoi}>
            <ul className={styles.raisons}>
              {!r.recupere && <li>Encore {heuresRestantes(r.restant_h)} h de récupération.</li>}
              {r.raisons.map((raison) => (
                <li key={raison}>{insecable(raison)}</li>
              ))}
              {regle && <li>{insecable(regle)}</li>}
            </ul>
          </Depliant>
        )}
      </section>
    </>
  )
}

/** Le chiffre monte de zéro à la récupération du jour. Rend de quoi l'accrocher. */
function useMontee(part: number) {
  const { animation } = useTheme()
  const chiffre = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const poser = (vu: number) => {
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
  return chiffre
}

function Sommeil({ etat, apresSaisie }: { etat: EtatDuJour; apresSaisie: () => void }) {
  const s = etat.sommeil
  const connue = s.moyenne_h !== null && s.moyenne_h !== undefined
  return (
    <section className={styles.sommeil} aria-labelledby="large-nuit" data-k="1.3" data-encre="clair">
      <h2 id="large-nuit" className={styles.titre}>
        Cette nuit
      </h2>
      <SaisieNuit
        derniere={s.derniere_nuit_h ?? null}
        qualiteNotee={s.derniere_nuit_qualite ?? null}
        noter={async (heures, qualite) => {
          const message = await noterNuit(heures, qualite)
          if (!message) apresSaisie()
          return message
        }}
      />
      <p className={styles.pied}>
        <Link to="/vie-courante/sommeil" className={styles.lien}>
          {connue
            ? `Moyenne sur 7 jours : ${nombre(s.moyenne_h as number)} h (${s.nuits_comptees} nuit${s.nuits_comptees > 1 ? 's' : ''})`
            : 'Pas encore de nuit cette semaine'}{' '}
          <i aria-hidden="true">→</i>
        </Link>
      </p>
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
    <section className={styles.poids} aria-labelledby="large-poids" data-k="1.3" data-encre="clair">
      <h2 id="large-poids" className={styles.titre}>
        Poids du corps
      </h2>
      <p className={styles.chiffre}>
        {p ? <Compteur valeur={p.kg} ecrire={(v) => kg(v, 1)} /> : <span>—</span>}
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
      <div className={styles.pied}>
        {erreur && (
          <p className={styles.erreur} role="alert">
            {erreur}
          </p>
        )}
        {p?.a_jour ? (
          <Depliant titre="Le calcul">
            <p>
              La moyenne de tes pesées des trois dernières semaines&nbsp;: une pesée isolée ne change pas tes
              charges.
            </p>
          </Depliant>
        ) : p ? (
          <p>Dernière pesée il y a plus de trois semaines.</p>
        ) : (
          <p>Une pesée par semaine, le lundi à jeun&nbsp;: tes max et tes charges en dépendent.</p>
        )}
      </div>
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
    <section className={styles.ecart} aria-labelledby="large-ecart" data-k="1.5" data-encre="clair">
      <h2 id="large-ecart" className={styles.titre}>
        Écart mérité ?
      </h2>
      <p className={styles.verdict} key={v.verdict}>
        {VERDICTS[v.verdict]}
      </p>
      <button type="button" className={styles.bouton} onClick={() => void noter()} disabled={enCours}>
        J’ai pris mon écart aujourd’hui
      </button>
      <Depliant
        className={styles.pied}
        titre="Les points"
        apercu={
          <span className={styles.points}>
            {/* Un nœud par point gagné ; le nombre est écrit à côté. */}
            <Filin className={styles.noeuds} part={v.points / 4} noeuds={4} />
            <span>{nombre(v.points)} sur 4</span>
          </span>
        }
      >
        <p>{insecable(v.phrase)}</p>
        {v.details.length > 0 && (
          <ul className={styles.raisons}>
            {v.details.map((d, i) => (
              <li key={`${i}-${d}`}>{insecable(d)}</li>
            ))}
          </ul>
        )}
      </Depliant>
    </section>
  )
}
