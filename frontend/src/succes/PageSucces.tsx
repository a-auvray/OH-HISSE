import { useState } from 'react'
import { Link } from 'react-router'

import { api } from '../api/client'
import { messageErreur } from '../api/types'
import { exiger, useDonnees } from '../commun/useDonnees'
import { Insigne } from './Insigne'
import { RARETES, trier } from './outils'
import styles from './Succes.module.css'

const ONGLETS = [
  { id: 'tout', libelle: 'Tout' },
  { id: 'streetlifting', libelle: 'Streetlifting' },
  { id: 'marine', libelle: 'Marine' },
  { id: 'vie_courante', libelle: 'Vie courante' },
  { id: 'objectifs', libelle: 'Objectifs' },
] as const

type Onglet = (typeof ONGLETS)[number]['id']

const nombre = (valeur: number) => valeur.toLocaleString('fr-FR', { maximumFractionDigits: 1 })

export function PageSucces() {
  const [vitrine] = useDonnees(async () => exiger(await api.GET('/api/succes'), (e) => messageErreur(e)), [])
  const [onglet, setOnglet] = useState<Onglet>('tout')

  return (
    <main className={styles.ecran}>
      <header className={styles.entete}>
        <h1>Mes succès</h1>
        {vitrine.etat === 'pret' && (
          <p className={styles.doux}>
            {vitrine.valeur.obtenus} sur {vitrine.valeur.total}
          </p>
        )}
        <Link className={styles.bouton} to="/">
          Retour à l’accueil
        </Link>
      </header>

      <nav className={styles.onglets} aria-label="Catégorie">
        {ONGLETS.map((o) => (
          <button
            key={o.id}
            type="button"
            className={styles.bouton}
            aria-pressed={onglet === o.id}
            onClick={() => setOnglet(o.id)}
          >
            {o.libelle}
          </button>
        ))}
      </nav>

      {vitrine.etat === 'chargement' && <p className={styles.doux}>Ouverture de la vitrine…</p>}
      {vitrine.etat === 'erreur' && <p role="alert">{vitrine.message}</p>}
      {vitrine.etat === 'pret' && (
        <ul className={styles.grille}>
          {trier(vitrine.valeur.succes.filter((s) => onglet === 'tout' || s.categorie === onglet)).map(
            (s) => (
              <li key={s.id} className={styles.carte}>
                <Insigne succes={s} />
                <div className={styles.texte}>
                  <span className={styles.rarete}>{RARETES[s.rarete]}</span>
                  <h2>{s.nom}</h2>
                  <p className={styles.doux}>{s.description || 'Succès caché : à découvrir.'}</p>
                  {s.obtenu_le && <p>Obtenu le {new Date(s.obtenu_le).toLocaleDateString('fr-FR')}</p>}
                  {s.seuil !== null && s.seuil !== undefined && s.seuil > 1 && (
                    <>
                      <progress
                        className={styles.progression}
                        max={s.seuil}
                        value={Math.min(s.valeur ?? 0, s.seuil)}
                        aria-label={`Progression vers ${s.nom}`}
                      />
                      <span className={styles.doux}>
                        {nombre(s.valeur ?? 0)} / {nombre(s.seuil)}
                      </span>
                    </>
                  )}
                </div>
              </li>
            ),
          )}
        </ul>
      )}
    </main>
  )
}
