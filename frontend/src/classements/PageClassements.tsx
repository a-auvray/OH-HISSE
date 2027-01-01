import { type FormEvent, type ReactNode, useContext, useState } from 'react'
import { Link } from 'react-router'

import { api } from '../api/client'
import type { components } from '../api/schema'
import { messageErreur } from '../api/types'
import { Depliant } from '../commun/Depliant'
import { exiger, useDonnees } from '../commun/useDonnees'
import { ContexteTheme } from '../themes/contexte'
import type { CoqueTheme } from '../themes/espacesCommuns'
import { Calcul } from './Calcul'
import styles from './Classements.module.css'

type Cercle = components['schemas']['CercleLu']
type Ligne = components['schemas']['Ligne']

const INJOIGNABLE = 'Le serveur ne répond pas. Réessaie dans un instant.'
const nombre = (valeur: number) => valeur.toLocaleString('fr-FR', { maximumFractionDigits: 2 })

const CE_QUI_SE_VOIT =
  'Les membres voient ton nom, ton titre et tes scores. Jamais ton poids, tes séances ni tes notes.'

/** Les classements entre amis. Dans un thème clair, la page prend sa coque. */
export function PageClassements({ Coque }: { Coque?: CoqueTheme }) {
  const [cercles, recharger] = useDonnees(
    async () => exiger(await api.GET('/api/cercles'), (e) => messageErreur(e)),
    [],
  )
  const [choix, setChoix] = useState<number | null>(null)

  let contenu: ReactNode
  if (cercles.etat === 'chargement') contenu = <p className={styles.doux}>Chargement…</p>
  else if (cercles.etat === 'erreur') contenu = <p role="alert">{cercles.message}</p>
  else {
    const cercle = cercles.valeur.find((c) => c.id === choix) ?? cercles.valeur[0]
    contenu = (
      <>
        {cercles.valeur.length > 1 && (
          <nav className={`${styles.barre} ${styles.cercles}`} aria-label="Cercle">
            {cercles.valeur.map((c) => (
              <button
                key={c.id}
                type="button"
                className={styles.bouton}
                aria-pressed={c.id === cercle?.id}
                onClick={() => setChoix(c.id)}
              >
                {c.nom}
              </button>
            ))}
          </nav>
        )}
        {cercle ? (
          <UnCercle key={cercle.id} cercle={cercle} recharger={recharger} />
        ) : (
          <p className={styles.seul}>
            Un cercle réunit quelques amis. Crée le tien, ou entre le code qu’on t’a donné.
          </p>
        )}
        <Rejoindre
          replie={!!cercle}
          entrer={(id) => {
            setChoix(id)
            recharger()
          }}
        />
      </>
    )
  }

  if (Coque) {
    return (
      <Coque espace="objectifs" titre="Entre amis" onglets={[]}>
        <div className={styles.page}>{contenu}</div>
      </Coque>
    )
  }
  return (
    <main className={styles.ecran}>
      <header className={`${styles.entete} ${styles.page}`}>
        <h1>Entre amis</h1>
        <Link className={styles.bouton} to="/">
          Retour à l’accueil
        </Link>
      </header>
      <div className={styles.page}>{contenu}</div>
    </main>
  )
}

function UnCercle({ cercle, recharger }: { cercle: Cercle; recharger: () => void }) {
  const [saison, setSaison] = useState<'actuelle' | 'precedente'>('actuelle')
  const [version, setVersion] = useState(0)
  const [aQuitter, setAQuitter] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [tableaux] = useDonnees(
    async () =>
      exiger(
        await api.GET('/api/cercles/{cercle_id}/classements', {
          params: { path: { cercle_id: cercle.id }, query: { saison } },
        }),
        (e) => messageErreur(e),
      ),
    [saison, version],
  )

  async function partager(partage: Cercle['partage']) {
    setErreur(null)
    try {
      const { error, response } = await api.PUT('/api/cercles/{cercle_id}/partage', {
        params: { path: { cercle_id: cercle.id } },
        body: partage,
      })
      if (!response.ok) setErreur(messageErreur(error))
    } catch {
      setErreur(INJOIGNABLE)
    }
    setVersion((v) => v + 1)
    recharger()
  }

  async function quitter() {
    try {
      await api.DELETE('/api/cercles/{cercle_id}/moi', { params: { path: { cercle_id: cercle.id } } })
      recharger()
    } catch {
      setErreur(INJOIGNABLE)
    }
  }

  const large = useContext(ContexteTheme)?.id === 'large'
  const lus = tableaux.etat === 'pret' ? tableaux.valeur : null
  const maForce = lus?.force.find((l) => l.moi)
  return (
    <>
      <div className={`${styles.barre} ${styles.saisons}`}>
        <button
          type="button"
          className={styles.bouton}
          aria-pressed={saison === 'actuelle'}
          onClick={() => setSaison('actuelle')}
        >
          Cette saison
        </button>
        <button
          type="button"
          className={styles.bouton}
          aria-pressed={saison === 'precedente'}
          onClick={() => setSaison('precedente')}
        >
          La précédente
        </button>
        {lus && <span className={styles.doux}>Trimestre {lus.saison}</span>}
      </div>

      {tableaux.etat === 'erreur' && <p role="alert">{tableaux.message}</p>}
      {lus && (
        <>
          <div className={styles.tableaux} data-tableaux>
            {large && maForce && (
              <p className={styles.place}>
                <b>{maForce.rang}</b> ta place en force, sur {lus.force.length}
              </p>
            )}
            <Tableau titre="Force" unite=" pts" lignes={lus.force} />
            <Tableau titre="Progression" unite=" %" signe="+" lignes={lus.progression} />
            <Tableau titre="Semaines en mer" unite=" sem." lignes={lus.semaines_en_mer} />
            <Tableau titre="Kilomètres nagés" unite=" km" lignes={lus.km} />
          </div>
          {lus.mon_calcul && (
            <Depliant
              className={styles.repli}
              titre="Mon calcul de force"
              apercu={maForce ? `${nombre(maForce.valeur)} points` : 'rien à compter'}
            >
              <Calcul calcul={lus.mon_calcul} force={maForce?.valeur ?? null} />
            </Depliant>
          )}
          <Depliant className={styles.repli} titre="Ce qui compte en mer">
            <p>
              Seules les sorties au niveau vert comptent, et la distance seulement sans dépasser le temps
              conseillé : aucun classement ne récompense le froid, la durée ou le mauvais temps.
            </p>
          </Depliant>
        </>
      )}

      {erreur && (
        <p className={styles.erreur} role="alert">
          {erreur}
        </p>
      )}
      <Depliant
        className={styles.repli}
        titre={cercle.nom}
        apercu={`${cercle.membres} ${cercle.membres > 1 ? 'membres' : 'membre'}, code ${cercle.code}`}
      >
        <div className={styles.dedans}>
          <p>
            Code à donner à un ami déjà inscrit : <span className={styles.code}>{cercle.code}</span>
          </p>
          <label>
            <input
              type="checkbox"
              checked={cercle.partage.streetlifting}
              onChange={(e) => void partager({ ...cercle.partage, streetlifting: e.target.checked })}
            />{' '}
            Montrer mes scores de force
          </label>
          <label>
            <input
              type="checkbox"
              checked={cercle.partage.marine}
              onChange={(e) => void partager({ ...cercle.partage, marine: e.target.checked })}
            />{' '}
            Montrer mes scores en mer
          </label>
          <p className={styles.doux}>{CE_QUI_SE_VOIT}</p>
          <div className={styles.barre}>
            {aQuitter ? (
              <>
                <button type="button" className={styles.bouton} onClick={() => void quitter()}>
                  Oui, quitter {cercle.nom}
                </button>
                <button type="button" className={styles.bouton} onClick={() => setAQuitter(false)}>
                  Rester
                </button>
              </>
            ) : (
              <button type="button" className={styles.bouton} onClick={() => setAQuitter(true)}>
                Quitter ce cercle
              </button>
            )}
          </div>
        </div>
      </Depliant>
    </>
  )
}

function Tableau({
  titre,
  unite,
  signe = '',
  lignes,
}: {
  titre: string
  unite: string
  signe?: string
  lignes: Ligne[]
}) {
  const premier = Math.max(...lignes.map((l) => l.valeur), 0)
  return (
    <section className={styles.carte} aria-label={titre}>
      <h2>{titre}</h2>
      {lignes.length === 0 ? (
        <p className={styles.doux}>Personne pour l’instant.</p>
      ) : (
        <ol className={styles.lignes}>
          {lignes.map((l, i) => (
            <li
              key={`${l.nom}-${i}`}
              data-moi={l.moi}
              // Sa part du premier : Le large en fait un trait sous la ligne.
              style={{ ['--part' as string]: premier > 0 ? Math.max(0, l.valeur / premier) : 0 }}
            >
              <span>{l.rang}</span>
              <span>
                {l.nom}
                {l.moi && ' (toi)'}
                <br />
                <small className={styles.doux}>{l.titre}</small>
              </span>
              <span className={styles.valeur}>
                {signe}
                {nombre(l.valeur)}
                {unite}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

/** Deux portes d'entrée : en grand quand on n'a pas de cercle, repliées quand on en a déjà un. */
function Rejoindre({ replie, entrer }: { replie: boolean; entrer: (cercle: number) => void }) {
  const [nom, setNom] = useState('')
  const [code, setCode] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)

  async function envoyer(evenement: FormEvent, quoi: 'creer' | 'rejoindre') {
    evenement.preventDefault()
    setErreur(null)
    try {
      const { data, error } =
        quoi === 'creer'
          ? await api.POST('/api/cercles', { body: { nom } })
          : await api.POST('/api/cercles/rejoindre', { body: { code } })
      if (data) {
        setNom('')
        setCode('')
        entrer(data.id)
      } else setErreur(messageErreur(error))
    } catch {
      setErreur(INJOIGNABLE)
    }
  }

  const refus = erreur && (
    <p className={styles.erreur} role="alert">
      {erreur}
    </p>
  )
  const rejoindre = (
    <>
      <label className={styles.champ}>
        <span>Code reçu</span>
        <input required minLength={4} value={code} onChange={(e) => setCode(e.target.value)} />
      </label>
      <p className={styles.doux}>{CE_QUI_SE_VOIT}</p>
      <button type="submit" className={styles.bouton}>
        Rejoindre
      </button>
    </>
  )
  const creer = (
    <>
      <label className={styles.champ}>
        <span>Nom du cercle</span>
        <input required maxLength={60} value={nom} onChange={(e) => setNom(e.target.value)} />
      </label>
      <p className={styles.doux}>Tu recevras un code à transmettre à tes amis.</p>
      <button type="submit" className={styles.bouton}>
        Créer
      </button>
    </>
  )
  if (replie)
    return (
      <>
        <Depliant className={styles.repli} titre="Rejoindre un autre cercle">
          <form className={styles.dedans} onSubmit={(e) => void envoyer(e, 'rejoindre')}>
            {rejoindre}
          </form>
        </Depliant>
        <Depliant className={styles.repli} titre="Créer un autre cercle">
          <form className={styles.dedans} onSubmit={(e) => void envoyer(e, 'creer')}>
            {creer}
          </form>
        </Depliant>
        {refus}
      </>
    )
  return (
    <div className={styles.tableaux} data-rejoindre>
      <form className={styles.carte} onSubmit={(e) => void envoyer(e, 'rejoindre')}>
        <h2>Rejoindre un cercle</h2>
        {rejoindre}
      </form>
      <form className={styles.carte} onSubmit={(e) => void envoyer(e, 'creer')}>
        <h2>Créer un cercle</h2>
        {creer}
      </form>
      {refus}
    </div>
  )
}
