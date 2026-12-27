import { type ReactNode, useContext, useState } from 'react'
import { Link } from 'react-router'

import { api } from '../api/client'
import { messageErreur } from '../api/types'
import { exiger, useDonnees } from '../commun/useDonnees'
import type { CoqueTheme } from '../themes/espacesCommuns'
import { ContexteTheme } from '../themes/contexte'
import { Drisse, Metaux } from '../themes/large/hors-espace/Medaille'
import { useEscale } from '../themes/large/hors-espace/useEscale'
import { Insigne } from './Insigne'
import { RARETES, trier } from './outils'
import { Gabarit, Niveau, Rangs } from './Progression'
import styles from './Succes.module.css'

const ONGLETS = [
  { id: 'tout', libelle: 'Tout' },
  { id: 'streetlifting', libelle: 'Streetlifting' },
  { id: 'marine', libelle: 'Marine' },
  { id: 'vie_courante', libelle: 'Vie courante' },
  { id: 'objectifs', libelle: 'Objectifs' },
] as const

/** Haut sur la coque : de l'acier partout, sans la ligne de flottaison. */
const FLANC = [2.6, -0.68] as const

type Onglet = (typeof ONGLETS)[number]['id']

const nombre = (valeur: number) => valeur.toLocaleString('fr-FR', { maximumFractionDigits: 1 })

/** La vitrine. Dans un thème clair, elle prend sa coque ; en Classique, son propre fond sombre. */
export function PageSucces({ Coque, amis = false }: { Coque?: CoqueTheme; amis?: boolean }) {
  const [vitrine] = useDonnees(async () => exiger(await api.GET('/api/succes'), (e) => messageErreur(e)), [])
  const large = useContext(ContexteTheme)?.id === 'large'
  // Au large, les médailles pendent au flanc du navire : c'est là qu'est l'acier.
  useEscale(large, 'streetlifting', 0.3, FLANC)
  const [onglet, setOnglet] = useState<Onglet>('tout')

  const compte = vitrine.etat === 'pret' && (
    <p className={`${styles.doux} ${styles.compte}`}>
      {vitrine.valeur.obtenus} sur {vitrine.valeur.total}
    </p>
  )
  const versLesAmis = amis && (
    <Link className={styles.bouton} to="/classements">
      Classements entre amis
    </Link>
  )
  const onglets: ReactNode = (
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
  )
  const lue = vitrine.etat === 'pret' ? vitrine.valeur : null
  const niveau = lue && onglet === 'tout' && <Niveau niveau={lue.niveau} />
  const rangs = lue && (onglet === 'tout' || onglet === 'streetlifting') && <Rangs rangs={lue.rangs} />
  const gabarit = lue && (onglet === 'tout' || onglet === 'vie_courante') && <Gabarit gabarit={lue.gabarit} />
  const contenu: ReactNode = (
    <div className={styles.vitrine} data-onglet={onglet}>
      {large && <Metaux />}
      {vitrine.etat === 'chargement' && <p className={styles.doux}>Ouverture de la vitrine…</p>}
      {vitrine.etat === 'erreur' && <p role="alert">{vitrine.message}</p>}
      {large ? (
        <>
          {(niveau || gabarit) && (
            <div className={styles.gauche}>
              {niveau}
              {gabarit}
            </div>
          )}
          {rangs}
        </>
      ) : (
        <>
          {niveau}
          {rangs}
          {gabarit}
        </>
      )}
      {vitrine.etat === 'pret' && (
        <ul className={styles.grille}>
          {trier(vitrine.valeur.succes.filter((s) => onglet === 'tout' || s.categorie === onglet)).map(
            (s) => (
              <li
                key={s.id}
                className={styles.carte}
                data-obtenu={s.obtenu_le !== null}
                data-rarete={s.rarete}
              >
                {large && s.obtenu_le && <Drisse rarete={s.rarete} />}
                <Insigne succes={s} />
                <div className={styles.texte}>
                  <span className={styles.rarete}>{RARETES[s.rarete]}</span>
                  <h2>{s.nom}</h2>
                  <p className={styles.doux}>{s.description || 'Succès caché : à découvrir.'}</p>
                  {s.obtenu_le && (
                    <p className={styles.date}>
                      Obtenu le {new Date(s.obtenu_le).toLocaleDateString('fr-FR')}
                    </p>
                  )}
                  {s.seuil !== null && s.seuil !== undefined && s.seuil > 1 && (
                    <>
                      <progress
                        className={styles.progression}
                        max={s.seuil}
                        value={Math.min(s.valeur ?? 0, s.seuil)}
                        aria-label={`Progression vers ${s.nom}`}
                      />
                      <span className={`${styles.doux} ${styles.avancement}`}>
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
    </div>
  )

  if (Coque) {
    return (
      <Coque
        espace={large ? 'streetlifting' : 'objectifs'}
        titre="Mes succès"
        onglets={[]}
        entete={
          <div className={styles.entete}>
            {onglets}
            {compte}
            {versLesAmis}
          </div>
        }
      >
        {contenu}
      </Coque>
    )
  }
  return (
    <main className={styles.ecran}>
      <header className={styles.entete}>
        <h1>Mes succès</h1>
        {compte}
        {versLesAmis}
        <Link className={styles.bouton} to="/">
          Retour à l’accueil
        </Link>
      </header>
      {onglets}
      {contenu}
    </main>
  )
}
