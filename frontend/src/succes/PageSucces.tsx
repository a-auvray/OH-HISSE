import { type ReactNode, useContext, useMemo, useState } from 'react'
import { Link } from 'react-router'

import { api } from '../api/client'
import { messageErreur } from '../api/types'
import { exiger, useDonnees } from '../commun/useDonnees'
import type { CoqueTheme } from '../themes/espacesCommuns'
import { ContexteTheme } from '../themes/contexte'
import { Metaux } from '../themes/large/hors-espace/Medaille'
import { Fiche, Groupe } from './Medailles'
import { ranger } from './outils'
import { Gabarit, Niveau, Rangs } from './Progression'
import styles from './Succes.module.css'

const ONGLETS = [
  { id: 'tout', libelle: 'Tout' },
  { id: 'streetlifting', libelle: 'Streetlifting' },
  { id: 'marine', libelle: 'Marine' },
  { id: 'vie_courante', libelle: 'Vie courante' },
  { id: 'objectifs', libelle: 'Objectifs' },
] as const

type Onglet = (typeof ONGLETS)[number]['id']

/**
 * La vitrine. À gauche, une réponse : ton niveau, et la médaille qu'on regarde (d'abord la plus proche du but).
 * À droite, les rangs de force et les médailles, avec leur seul nom.
 */
export function PageSucces({ Coque, amis = false }: { Coque?: CoqueTheme; amis?: boolean }) {
  const [vitrine] = useDonnees(async () => exiger(await api.GET('/api/succes'), (e) => messageErreur(e)), [])
  const large = useContext(ContexteTheme)?.id === 'large'
  const [onglet, setOnglet] = useState<Onglet>('tout')
  const [choisi, setChoisi] = useState<string | null>(null)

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
  const visibles = useMemo(
    () => (lue?.succes ?? []).filter((s) => onglet === 'tout' || s.categorie === onglet),
    [lue, onglet],
  )
  const { presque, obtenus, autres } = useMemo(() => ranger(visibles), [visibles])
  const proche = presque[0] ?? obtenus[0] ?? autres[0]
  const montre = visibles.find((s) => s.id === choisi) ?? proche
  const groupe = { choisi: montre?.id, choisir: setChoisi }

  const contenu: ReactNode = (
    <div className={styles.vitrine}>
      {large && <Metaux />}
      {vitrine.etat === 'chargement' && <p className={styles.doux}>Ouverture de la vitrine…</p>}
      {vitrine.etat === 'erreur' && <p role="alert">{vitrine.message}</p>}
      {lue && (
        <>
          <div className={styles.gauche}>
            {onglet === 'tout' && <Niveau niveau={lue.niveau} />}
            {montre && <Fiche succes={montre} proche={montre === presque[0]} />}
            {(onglet === 'tout' || onglet === 'vie_courante') && <Gabarit gabarit={lue.gabarit} />}
          </div>
          <div className={styles.droite}>
            {(onglet === 'tout' || onglet === 'streetlifting') && <Rangs rangs={lue.rangs} />}
            <Groupe titre="Bientôt à toi" succes={presque} {...groupe} />
            <Groupe titre="Obtenus" succes={obtenus} {...groupe} />
            <Groupe titre="À gagner" succes={autres} {...groupe} />
          </div>
        </>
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
