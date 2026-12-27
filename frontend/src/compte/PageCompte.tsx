import { type FormEvent, useContext, useState } from 'react'
import { Link } from 'react-router'

import { api, API_URL } from '../api/client'
import { messageErreur } from '../api/types'
import { exiger, useDonnees } from '../commun/useDonnees'
import { useSession, type Utilisateur } from '../session/contexte'
import { ContexteTheme } from '../themes/contexte'
import type { CoqueTheme } from '../themes/espacesCommuns'
import { FLANC, useEscale } from '../themes/large/hors-espace/useEscale'
import { Pochoir } from '../themes/large/pieces/Pochoir'
import styles from './Compte.module.css'

const INJOIGNABLE = 'Le serveur ne répond pas. Réessaie dans un instant.'
const quitter = () => window.location.assign('/')

/** « Mon compte » : mot de passe, données, invitations (administrateur), suppression. Commun à tous les thèmes. */
export function PageCompte({ utilisateur, Coque }: { utilisateur: Utilisateur; Coque?: CoqueTheme }) {
  const { seDeconnecter } = useSession()
  // Au large, ton nom est peint au flanc du navire, comme le sien.
  const large = useContext(ContexteTheme)?.id === 'large'
  useEscale(large, 'streetlifting', 0.3, FLANC)

  const session = (
    <section className={styles.carte}>
      <h2>Session</h2>
      <button className={styles.discret} type="button" onClick={() => void seDeconnecter().then(quitter)}>
        Se déconnecter
      </button>
    </section>
  )

  const sections = (
    <>
      {utilisateur.est_admin && <Invitations />}
      <MotDePasse />
      <Reperes femmes={utilisateur.reperes_femmes} />
      <Taille femmes={utilisateur.reperes_femmes} cm={utilisateur.taille_cm ?? null} />

      <section className={styles.carte}>
        <h2>Rappels</h2>
        <p className={styles.aide}>Poids et sommeil à noter, séance prévue, bilan de la semaine.</p>
        <Link className={styles.discret} to="/rappels">
          Régler mes rappels
        </Link>
      </section>

      <section className={styles.carte}>
        <h2>Mes données</h2>
        <p className={styles.aide}>Tout ce que l’application sait de toi, dans un fichier JSON.</p>
        <a className={styles.discret} href={`${API_URL}/api/compte/export`} download>
          Télécharger mes données
        </a>
        <Restauration />
      </section>

      {!large && session}

      {!utilisateur.est_admin && <Suppression />}
    </>
  )

  if (Coque) {
    return (
      <Coque espace={large ? 'streetlifting' : 'objectifs'} titre="Mon compte" onglets={[]}>
        {large ? (
          <div className={styles.registre}>
            <div className={styles.qui}>
              <p
                className={styles.nom}
                style={{ ['--lettres' as string]: Math.max(6, utilisateur.nom_affiche.length) }}
              >
                <Pochoir texte={utilisateur.nom_affiche} />
              </p>
              {session}
            </div>
            <div className={styles.pages}>{sections}</div>
          </div>
        ) : (
          <div className={styles.colonne}>{sections}</div>
        )}
      </Coque>
    )
  }
  return (
    <main className={styles.ecran}>
      <header className={styles.entete}>
        <h1>Mon compte</h1>
        <Link className={styles.discret} to="/">
          Retour à l’accueil
        </Link>
      </header>
      {sections}
    </main>
  )
}

/** Le chemin retour de l'export, sur un compte vide seulement : rien n'est jamais écrasé. */
function Restauration() {
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null)

  async function restaurer(fichier: File) {
    let donnees: Record<string, unknown>
    try {
      donnees = JSON.parse(await fichier.text()) as Record<string, unknown>
    } catch {
      setMessage({ ok: false, texte: 'Ce fichier n’est pas du JSON.' })
      return
    }
    try {
      const { error, response } = await api.POST('/api/compte/restauration', { body: donnees })
      if (response.ok) setMessage({ ok: true, texte: 'Données restaurées.' })
      else setMessage({ ok: false, texte: messageErreur(error) })
    } catch {
      setMessage({ ok: false, texte: INJOIGNABLE })
    }
  }

  return (
    <>
      <label className={styles.aide}>
        Restaurer un fichier (sur un compte vide){' '}
        <input
          type="file"
          accept="application/json,.json"
          onChange={(e) => {
            const fichier = e.target.files?.[0]
            if (fichier) void restaurer(fichier)
          }}
        />
      </label>
      {message && (
        <p className={message.ok ? styles.aide : styles.erreur} role={message.ok ? 'status' : 'alert'}>
          {message.texte}
        </p>
      )}
    </>
  )
}

function Reperes({ femmes }: { femmes: boolean }) {
  const [coche, setCoche] = useState(femmes)
  const [erreur, setErreur] = useState<string | null>(null)

  async function regler(valeur: boolean) {
    setCoche(valeur)
    setErreur(null)
    try {
      const { error, response } = await api.PUT('/api/compte/preferences', {
        body: { reperes_femmes: valeur },
      })
      if (response.ok) return
      setErreur(messageErreur(error))
    } catch {
      setErreur(INJOIGNABLE)
    }
    setCoche(!valeur)
  }

  return (
    <section className={styles.carte}>
      <h2>Rangs de force</h2>
      <label>
        <input type="checkbox" checked={coche} onChange={(e) => void regler(e.target.checked)} /> Utiliser les
        repères femmes
      </label>
      <p className={styles.aide}>
        Les rangs rapportent la charge au poids du corps. Ce sont des repères de jeu, pas des normes.
      </p>
      {erreur && (
        <p className={styles.erreur} role="alert">
          {erreur}
        </p>
      )}
    </section>
  )
}

/** La taille, facultative : avec le poids, elle donne le titre de gabarit des Succès. */
function Taille({ femmes, cm }: { femmes: boolean; cm: number | null }) {
  const [valeur, setValeur] = useState(cm === null ? '' : String(cm))
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null)

  async function enregistrer(evenement: FormEvent) {
    evenement.preventDefault()
    try {
      const { error, response } = await api.PUT('/api/compte/preferences', {
        body: { reperes_femmes: femmes, taille_cm: Number(valeur) },
      })
      if (response.ok) setMessage({ ok: true, texte: 'Taille enregistrée.' })
      else setMessage({ ok: false, texte: messageErreur(error) })
    } catch {
      setMessage({ ok: false, texte: INJOIGNABLE })
    }
  }

  return (
    <form className={styles.carte} onSubmit={enregistrer}>
      <h2>Mon gabarit</h2>
      <label className={styles.champ}>
        <span>Taille (cm)</span>
        <input
          type="number"
          min={100}
          max={250}
          required
          value={valeur}
          onChange={(e) => setValeur(e.target.value)}
        />
      </label>
      <p className={styles.aide}>Avec ta dernière pesée, elle donne ton titre dans les Succès.</p>
      {message && (
        <p className={message.ok ? styles.succes : styles.erreur} role={message.ok ? 'status' : 'alert'}>
          {message.texte}
        </p>
      )}
      <button className={styles.bouton} type="submit">
        Enregistrer ma taille
      </button>
    </form>
  )
}

function MotDePasse() {
  const [actuel, setActuel] = useState('')
  const [nouveau, setNouveau] = useState('')
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null)

  async function changer(evenement: FormEvent) {
    evenement.preventDefault()
    try {
      const { error, response } = await api.POST('/api/compte/mot-de-passe', {
        body: { mot_de_passe_actuel: actuel, nouveau },
      })
      if (response.ok) {
        setActuel('')
        setNouveau('')
        setMessage({ ok: true, texte: 'Mot de passe changé. Tes autres appareils sont déconnectés.' })
      } else setMessage({ ok: false, texte: messageErreur(error) })
    } catch {
      setMessage({ ok: false, texte: INJOIGNABLE })
    }
  }

  return (
    <form className={styles.carte} onSubmit={changer}>
      <h2>Mot de passe</h2>
      <label className={styles.champ}>
        <span>Mot de passe actuel</span>
        <input
          type="password"
          autoComplete="current-password"
          required
          value={actuel}
          onChange={(e) => setActuel(e.target.value)}
        />
      </label>
      <label className={styles.champ}>
        <span>Nouveau mot de passe (12 caractères au moins)</span>
        <input
          type="password"
          autoComplete="new-password"
          required
          minLength={12}
          value={nouveau}
          onChange={(e) => setNouveau(e.target.value)}
        />
      </label>
      {message && (
        <p className={message.ok ? styles.succes : styles.erreur} role={message.ok ? 'status' : 'alert'}>
          {message.texte}
        </p>
      )}
      <button className={styles.bouton} type="submit">
        Changer
      </button>
    </form>
  )
}

interface Lien {
  titre: string
  adresse: string
}

function Invitations() {
  const [comptes] = useDonnees(
    async () => exiger(await api.GET('/api/admin/comptes'), (e) => messageErreur(e)),
    [],
  )
  const [lien, setLien] = useState<Lien | null>(null)
  const [copie, setCopie] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  function montrer(titre: string, chemin: string, jeton: string) {
    setCopie(false)
    setErreur(null)
    setLien({ titre, adresse: `${window.location.origin}/${chemin}#${jeton}` })
  }

  async function inviter() {
    const { data, error } = await api.POST('/api/admin/invitations')
    if (data) montrer('Invitation : valable 7 jours, pour une seule personne.', 'invitation', data.jeton)
    else setErreur(messageErreur(error))
  }

  async function debloquer(id: number, nom: string) {
    const { data, error } = await api.POST('/api/admin/comptes/{compte_id}/reinitialisation', {
      params: { path: { compte_id: id } },
    })
    if (data) montrer(`Nouveau mot de passe pour ${nom} : valable 24 heures.`, 'mot-de-passe', data.jeton)
    else setErreur(messageErreur(error))
  }

  return (
    <section className={styles.carte}>
      <h2>Mes potes</h2>
      <p className={styles.aide}>Envoie le lien toi-même (message privé) : il n’est affiché qu’une fois.</p>
      <button className={styles.bouton} type="button" onClick={() => void inviter()}>
        Créer un lien d’invitation
      </button>

      {lien && (
        <div className={styles.lien} role="status">
          <span>{lien.titre}</span>
          <code>{lien.adresse}</code>
          <button
            className={styles.discret}
            type="button"
            onClick={() => void navigator.clipboard.writeText(lien.adresse).then(() => setCopie(true))}
          >
            {copie ? 'Copié' : 'Copier le lien'}
          </button>
        </div>
      )}
      {erreur && (
        <p className={styles.erreur} role="alert">
          {erreur}
        </p>
      )}

      {comptes.etat === 'pret' && (
        <ul className={styles.comptes}>
          {comptes.valeur.map((c) => (
            <li key={c.id}>
              <span>
                {c.nom_affiche} <span className={styles.aide}>{c.email}</span>
              </span>
              <button
                className={styles.discret}
                type="button"
                onClick={() => void debloquer(c.id, c.nom_affiche)}
              >
                Mot de passe oublié
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function Suppression() {
  const [motDePasse, setMotDePasse] = useState('')
  const [compris, setCompris] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  async function supprimer(evenement: FormEvent) {
    evenement.preventDefault()
    try {
      const { error, response } = await api.POST('/api/compte/suppression', {
        body: { mot_de_passe_actuel: motDePasse },
      })
      if (response.ok) quitter()
      else setErreur(messageErreur(error))
    } catch {
      setErreur(INJOIGNABLE)
    }
  }

  return (
    <form className={styles.carte} onSubmit={supprimer}>
      <h2>Supprimer mon compte</h2>
      <p className={styles.aide}>Séances, sorties, pesées, objectifs : tout est effacé, sans retour.</p>
      <label>
        <input type="checkbox" checked={compris} onChange={(e) => setCompris(e.target.checked)} /> J’ai
        compris que c’est définitif
      </label>
      <label className={styles.champ}>
        <span>Mot de passe, pour confirmer</span>
        <input
          type="password"
          autoComplete="current-password"
          required
          value={motDePasse}
          onChange={(e) => setMotDePasse(e.target.value)}
        />
      </label>
      {erreur && (
        <p className={styles.erreur} role="alert">
          {erreur}
        </p>
      )}
      <button className={styles.discret} type="submit" disabled={!compris}>
        Supprimer définitivement
      </button>
    </form>
  )
}
