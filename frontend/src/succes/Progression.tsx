import { use, useEffect, useState } from 'react'
import { Link } from 'react-router'

import type { components } from '../api/schema'
import { Depliant } from '../commun/Depliant'
import { ContexteTheme } from '../themes/contexte'
import { Filin } from '../themes/large/pieces/Filin'
import { Pochoir } from '../themes/large/pieces/Pochoir'
import styles from './Succes.module.css'

type Vitrine = components['schemas']['Vitrine']

const nombre = (valeur: number) => valeur.toLocaleString('fr-FR', { maximumFractionDigits: 2 })

const MEMOIRE = 'oh-hisse.niveau-vu.v1'

/**
 * Le niveau à montrer : celui de ta dernière visite d'abord, puis le nouveau s'il a monté. Le chiffre se repeint
 * alors sous tes yeux.
 */
function useNiveauVu(niveau: number): number {
  const [montre, setMontre] = useState(() => {
    try {
      const vu = Number(localStorage.getItem(MEMOIRE))
      return vu > 0 && vu < niveau ? vu : niveau
    } catch {
      return niveau
    }
  })
  useEffect(() => {
    const attente = setTimeout(() => {
      setMontre(niveau)
      try {
        localStorage.setItem(MEMOIRE, String(niveau))
      } catch {
        // Stockage fermé : le niveau s'affiche, sans mémoire.
      }
    }, 900)
    return () => clearTimeout(attente)
  }, [niveau])
  return montre
}

/** Le chiffre et le chemin du niveau au large : le pochoir sur la coque, et une corde qui se hisse. */
function NiveauAuPochoir({ niveau, part }: { niveau: number; part: number }) {
  const montre = useNiveauVu(niveau)
  return (
    <>
      <span className={styles.numero}>
        <span className="sr-only">{niveau}</span>
        <Pochoir texte={String(montre)} muet />
      </span>
      <Filin className={styles.corde} part={montre < niveau ? 0 : part} />
    </>
  )
}

/** Le niveau d'assiduité : il monte avec la régularité, pas avec la force. */
export function Niveau({ niveau }: { niveau: Vitrine['niveau'] }) {
  const reste = niveau.suivant - niveau.experience
  const large = use(ContexteTheme)?.id === 'large'
  return (
    <section className={styles.niveau} aria-label="Niveau">
      {large ? (
        <NiveauAuPochoir
          niveau={niveau.niveau}
          part={(niveau.experience - niveau.debut) / (niveau.suivant - niveau.debut)}
        />
      ) : (
        <span className={styles.numero}>{niveau.niveau}</span>
      )}
      <div className={styles.texte}>
        <h2>{niveau.titre}</h2>
        <progress
          className={styles.progression}
          max={niveau.suivant - niveau.debut}
          value={niveau.experience - niveau.debut}
          aria-label="Progression vers le niveau suivant"
        />
        <span className={styles.doux}>
          {nombre(niveau.experience)} points, encore {nombre(reste)} pour le niveau {niveau.niveau + 1}
        </span>
      </div>
    </section>
  )
}

/** Le titre de gabarit : la taille et la dernière pesée. Un jeu, pas un avis médical. */
export function Gabarit({ gabarit }: { gabarit: Vitrine['gabarit'] }) {
  return (
    <section className={styles.gabarit} aria-label="Gabarit">
      {gabarit ? (
        <Depliant titre="Gabarit" apercu={gabarit.titre}>
          <p>
            Indice de masse corporelle {nombre(gabarit.imc)} ({gabarit.repere_oms}, repères OMS).
            {gabarit.prochain &&
              ` « ${gabarit.prochain} » à partir de ${nombre(gabarit.prochain_kg ?? 0)} kg.`}
          </p>
          <p>Le titre est un jeu : cet indice ne distingue pas le muscle de la graisse.</p>
        </Depliant>
      ) : (
        <Depliant titre="Gabarit" apercu="à découvrir">
          <p>
            Donne ta taille dans <Link to="/compte#gabarit">Mon compte</Link> et pèse-toi pour avoir ton
            titre.
          </p>
        </Depliant>
      )}
    </section>
  )
}

type Rang = Vitrine['rangs'][number]

/** Comment on arrive au prochain rang, chiffre par chiffre. */
function calcul(r: Rang): string {
  if (r.rang === null) return 'Une série lourde et une pesée suffisent.'
  const rapport = `${nombre(r.rapport ?? 0)} × le poids du corps`
  if (r.prochain === null) return `${rapport}. Aucun rang au-dessus.`
  if (r.seuil === null || r.poids_kg === null || r.manque_kg === null)
    return `${rapport}. Prochain : ${r.prochain}.`
  const cible = r.seuil * r.poids_kg
  const mieux = r.meilleur_kg ?? 0
  return (
    `${r.prochain} à ${nombre(r.seuil)} × ${nombre(r.poids_kg)} kg = ${nombre(cible)} kg. ` +
    `Ton mieux : ${nombre(mieux)} kg. Il manque ${nombre(cible - mieux)} kg, soit ${nombre(r.manque_kg)} kg sur la barre.`
  )
}

/** Les rangs de force, par mouvement : la charge rapportée au poids du corps. */
export function Rangs({ rangs }: { rangs: Vitrine['rangs'] }) {
  return (
    <section className={styles.rangs} aria-label="Rangs de force">
      <ul className={styles.rangee}>
        {rangs.map((r) => (
          <li key={r.id} className={styles.rang}>
            <span className={styles.mouvement}>{r.nom}</span>
            <h2>{r.rang ?? 'À mesurer'}</h2>
            <span className={styles.marches} aria-hidden="true">
              {[1, 2, 3, 4, 5].map((m) => (
                <i key={m} data-gravie={r.marche >= m} />
              ))}
            </span>
            {r.rang !== null && (r.prochain === null || r.manque_kg !== null) && (
              <span>{r.prochain === null ? 'au sommet' : `encore ${nombre(r.manque_kg ?? 0)} kg`}</span>
            )}
          </li>
        ))}
      </ul>
      <Depliant titre="Le calcul">
        <dl className={styles.calcul}>
          {rangs.map((r) => (
            <div key={r.id}>
              <dt>{r.nom}</dt>
              <dd>{calcul(r)}</dd>
            </div>
          ))}
        </dl>
      </Depliant>
    </section>
  )
}
