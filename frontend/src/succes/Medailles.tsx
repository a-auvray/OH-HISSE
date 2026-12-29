import { memo, useContext } from 'react'

import { ContexteTheme } from '../themes/contexte'
import { Drisse } from '../themes/large/hors-espace/Medaille'
import { Filin } from '../themes/large/pieces/Filin'
import { Insigne } from './Insigne'
import { avancement, RARETES, type Succes } from './outils'
import styles from './Succes.module.css'

const nombre = (valeur: number) => valeur.toLocaleString('fr-FR', { maximumFractionDigits: 1 })

const seCompte = (s: Succes): s is Succes & { seuil: number } => (s.seuil ?? 0) > 1

interface PropsGroupe {
  titre: string
  succes: readonly Succes[]
  choisi: string | undefined
  choisir: (id: string) => void
}

/** Une rangée de médailles : l'objet et son nom. Le reste se lit dans la fiche, quand on en touche une. */
export function Groupe({ titre, succes, choisi, choisir }: PropsGroupe) {
  if (succes.length === 0) return null
  return (
    <section className={styles.groupe} aria-label={titre}>
      <h2>
        {titre} <span className={styles.combien}>{succes.length}</span>
      </h2>
      <ul className={styles.grille}>
        {succes.map((s) => (
          <Piece key={s.id} succes={s} choisie={s.id === choisi} choisir={choisir} />
        ))}
      </ul>
    </section>
  )
}

/** Mémorisée : passer d'une médaille à l'autre n'en redessine que deux sur quatre-vingt-dix. */
const Piece = memo(function Piece({
  succes: s,
  choisie,
  choisir,
}: {
  succes: Succes
  choisie: boolean
  choisir: (id: string) => void
}) {
  const large = useContext(ContexteTheme)?.id === 'large'
  const montrer = () => choisir(s.id)
  return (
    <li className={styles.carte} data-obtenu={s.obtenu_le !== null} data-rarete={s.rarete}>
      {large && s.obtenu_le && <Drisse rarete={s.rarete} />}
      <button
        type="button"
        className={styles.piece}
        aria-current={choisie || undefined}
        aria-controls="fiche-succes"
        onClick={montrer}
        onFocus={montrer}
        // Le mouvement, pas le survol : la page qui défile sous une souris immobile ne change rien.
        onPointerMove={(e) => e.pointerType === 'mouse' && montrer()}
      >
        <Insigne succes={s} />
        <span className={styles.nom}>{s.nom}</span>
        <span className="sr-only">
          {s.obtenu_le
            ? ', obtenu'
            : seCompte(s)
              ? `, ${nombre(s.valeur ?? 0)} sur ${nombre(s.seuil)}`
              : ', à gagner'}
        </span>
      </button>
    </li>
  )
})

/** La seule place où se lit une médaille : sa condition, son avancée ou sa date, sa rareté. */
export function Fiche({ succes: s, proche }: { succes: Succes; proche: boolean }) {
  const large = useContext(ContexteTheme)?.id === 'large'
  const mesure = !s.obtenu_le && seCompte(s)
  return (
    <section id="fiche-succes" className={styles.fiche} aria-label="La médaille choisie" aria-live="polite">
      {proche && <p className={styles.proche}>Le plus proche</p>}
      <h2>{s.nom}</h2>
      {mesure && (
        <>
          <p className={styles.avancement}>
            {nombre(s.valeur ?? 0)} <span>/ {nombre(s.seuil)}</span>
          </p>
          {large && <Filin className={styles.corde} part={avancement(s)} />}
          <progress
            className={styles.progression}
            max={s.seuil}
            value={Math.min(s.valeur ?? 0, s.seuil)}
            aria-label={`Progression vers ${s.nom}`}
          />
        </>
      )}
      <p>{s.description || 'Succès caché : à découvrir.'}</p>
      <p className={styles.doux}>
        {RARETES[s.rarete]}
        {s.obtenu_le && `, obtenu le ${new Date(s.obtenu_le).toLocaleDateString('fr-FR')}`}
      </p>
    </section>
  )
}
