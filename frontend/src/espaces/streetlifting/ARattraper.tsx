import { type ReactNode, useState } from 'react'

import type { SeanceEnRetard } from '../../api/types'
import { dateCourte, dateLongue } from '../../commun/format'
import large from './ARattraper.module.css'
import { Decaler } from './Decaler'
import styles from './Decaler.module.css'
import ui from './ui.module.css'
import { useSeanceDuJour } from './useSeanceDuJour'

/** Les séances dont le jour est passé : elles restent là tant qu'on n'a rien décidé. */
export function ARattraper({
  seances,
  fait,
}: {
  seances: SeanceEnRetard[]
  fait: (phrase: string, seance: SeanceEnRetard) => void
}) {
  const [ouverte, setOuverte] = useState<string | null>(null)
  if (seances.length === 0) return null

  return (
    <section
      className={`${styles.rattraper} ${large.rattraper}`}
      aria-label="Séances à rattraper"
      onKeyDown={(e) => {
        // Dans Le large, la décision s'ouvre par-dessus la page : Échap la referme avant de quitter l'espace.
        if (e.key !== 'Escape' || !ouverte || document.documentElement.dataset.theme !== 'large') return
        e.preventDefault()
        setOuverte(null)
      }}
    >
      <h2>
        {seances.length > 1 ? `${seances.length} séances à rattraper` : 'Une séance à rattraper'}
        <span className={large.precision} aria-hidden="true">
          , à décaler ou à abandonner
        </span>
      </h2>
      <ul>
        {seances.map((s) => {
          const cle = `${s.bloc_id}-${s.rang_modele}`
          return (
            <li key={cle}>
              <div className={styles.ligne}>
                <span className={large.pavillon}>
                  <b>{s.titre}</b>
                  <span className={large.longue}>, prévue {dateLongue(s.date)}</span>
                  <span className={large.jour} aria-hidden="true">
                    , {dateCourte(s.date)}
                  </span>
                </span>
                <button
                  type="button"
                  className={`${ui.bouton} ${large.decider}`}
                  aria-expanded={ouverte === cle}
                  aria-label={`Décider pour ${s.titre}, prévue ${dateLongue(s.date)}`}
                  onClick={() => setOuverte(ouverte === cle ? null : cle)}
                >
                  {ouverte === cle ? 'Plus tard' : 'Décaler ou abandonner'}
                </button>
              </div>
              {ouverte === cle && (
                <div className={large.decision}>
                  <p className={large.rappel} aria-hidden="true">
                    <b>{s.titre}</b>, prévue {dateLongue(s.date)}
                  </p>
                  <Decaler seance={s} fait={(phrase) => fait(phrase, s)} />
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/**
 * Autour de la séance du jour, quel que soit le thème ou la variante : ce qui reste à rattraper, et le jour de
 * la séance montrée quand ce n'est pas aujourd'hui. Après un changement, la vue est recalculée.
 */
export function AvecRattrapage({ children }: { children: ReactNode }) {
  const { donnees, recharger } = useSeanceDuJour()
  const [version, setVersion] = useState(0)
  const seance = donnees.etat === 'pret' ? donnees.valeur : null

  return (
    <>
      <ARattraper
        seances={seance?.a_rattraper ?? []}
        fait={() => {
          recharger()
          setVersion((v) => v + 1)
        }}
      />
      {seance?.prevue_le && (
        <p className={`${styles.plusTard} ${large.dejaDit}`}>
          Rien de prévu aujourd’hui. Voici ta prochaine séance, <b>{dateLongue(seance.prevue_le)}</b>.
        </p>
      )}
      {(seance?.reunies ?? []).length > 1 && (
        <p className={`${styles.plusTard} ${large.dejaDit}`}>
          {(seance?.reunies ?? []).length} blocs prévoient une séance ce jour-là :{' '}
          {(seance?.reunies ?? []).map((r, i) => (
            <span key={r.bloc.id}>
              {i > 0 && ', '}
              <b>{r.nom}</b> ({r.bloc.nom})
            </span>
          ))}
          . Les voici en une seule séance ; elle comptera pour chacun.
        </p>
      )}
      <div key={version} className={styles.vue}>
        {children}
      </div>
    </>
  )
}
