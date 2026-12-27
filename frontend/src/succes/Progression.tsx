import { Link } from 'react-router'

import type { components } from '../api/schema'
import styles from './Succes.module.css'

type Vitrine = components['schemas']['Vitrine']

const nombre = (valeur: number) => valeur.toLocaleString('fr-FR', { maximumFractionDigits: 2 })

/** Le niveau d'assiduité : il monte avec la régularité, pas avec la force. */
export function Niveau({ niveau }: { niveau: Vitrine['niveau'] }) {
  const reste = niveau.suivant - niveau.experience
  return (
    <section className={styles.niveau} aria-label="Niveau">
      <span className={styles.numero}>{niveau.niveau}</span>
      <div className={styles.texte}>
        <h2>{niveau.titre}</h2>
        <progress
          className={styles.progression}
          max={niveau.suivant - niveau.debut}
          value={niveau.experience - niveau.debut}
          aria-label="Progression vers le niveau suivant"
        />
        <span className={styles.doux}>
          <span className={styles.points}>{nombre(niveau.experience)} points</span>
          <span className={styles.puce}> · </span>encore {nombre(reste)} pour le niveau {niveau.niveau + 1}
        </span>
      </div>
    </section>
  )
}

/** Le titre de gabarit : la taille et la dernière pesée. Un jeu, pas un avis médical. */
export function Gabarit({ gabarit }: { gabarit: Vitrine['gabarit'] }) {
  return (
    <section className={styles.niveau} aria-label="Gabarit">
      <div className={styles.texte}>
        <span className={styles.rarete}>Gabarit</span>
        {gabarit ? (
          <>
            <h2>{gabarit.titre}</h2>
            <span className={styles.doux}>
              Indice de masse corporelle {nombre(gabarit.imc)} ({gabarit.repere_oms}, repères OMS).
              {gabarit.prochain &&
                ` « ${gabarit.prochain} » à partir de ${nombre(gabarit.prochain_kg ?? 0)} kg.`}
            </span>
            <span className={styles.doux}>
              Le titre est un jeu : cet indice ne distingue pas le muscle de la graisse.
            </span>
          </>
        ) : (
          <span className={styles.doux}>
            Donne ta taille dans <Link to="/compte">Mon compte</Link> et pèse-toi pour avoir ton titre.
          </span>
        )}
      </div>
    </section>
  )
}

/** Les rangs de force, par mouvement : la charge rapportée au poids du corps. */
export function Rangs({ rangs }: { rangs: Vitrine['rangs'] }) {
  return (
    <section className={styles.rangs} aria-label="Rangs de force">
      {rangs.map((r) => (
        <article key={r.id} className={styles.rang} data-marche={r.marche}>
          <span className={styles.rarete}>{r.nom}</span>
          <h2>{r.rang ?? 'Pas encore mesuré'}</h2>
          <span className={styles.marches} aria-hidden="true">
            {[1, 2, 3, 4, 5].map((m) => (
              <i key={m} data-gravie={r.marche >= m} />
            ))}
          </span>
          {r.rang !== null && r.prochain !== null && r.seuil !== null && r.poids_kg !== null && (
            <p className={styles.doux}>
              Ton mieux : {nombre(r.meilleur_kg ?? 0)} kg. {r.prochain} à {nombre(r.seuil ?? 0)} ×{' '}
              {nombre(r.poids_kg ?? 0)} kg = {nombre((r.seuil ?? 0) * (r.poids_kg ?? 0))} kg.
            </p>
          )}
          <p className={styles.doux}>
            {r.rang === null
              ? 'Une série lourde et une pesée suffisent.'
              : r.prochain === null
                ? `${nombre(r.rapport ?? 0)} × le poids du corps. Au sommet.`
                : r.manque_kg === null
                  ? `${nombre(r.rapport ?? 0)} × le poids du corps. Prochain : ${r.prochain}.`
                  : `Encore ${nombre(r.manque_kg)} kg pour ${r.prochain}.`}
          </p>
        </article>
      ))}
    </section>
  )
}
