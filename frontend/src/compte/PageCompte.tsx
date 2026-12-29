import { type FormEvent, useContext, useState } from 'react'
import { Link, useLocation } from 'react-router'

import { api, API_URL } from '../api/client'
import { messageErreur } from '../api/types'
import { exiger, useDonnees } from '../commun/useDonnees'
import { useSession, type Utilisateur } from '../session/contexte'
import { ContexteTheme } from '../themes/contexte'
import type { CoqueTheme } from '../themes/espacesCommuns'
import { Pochoir } from '../themes/large/pieces/Pochoir'
import styles from './Compte.module.css'
import { Ligne } from './Ligne'

const INJOIGNABLE = 'Le serveur ne répond pas. Réessaie dans un instant.'
const quitter = () => window.location.assign('/')

/**
 * « Mon compte », à la manière des réglages d'un téléphone : des lignes groupées avec leur valeur, et le
 * formulaire de celle qu'on touche. Commun à tous les thèmes.
 */
export function PageCompte({ utilisateur, Coque }: { utilisateur: Utilisateur; Coque?: CoqueTheme }) {
  const { seDeconnecter } = useSession()
  const { hash } = useLocation()
  // Au large, ton nom est peint au flanc du navire, comme le sien.
  const large = useContext(ContexteTheme)?.id === 'large'

  const session = (
    <button className={styles.discret} type="button" onClick={() => void seDeconnecter().then(quitter)}>
      Se déconnecter
    </button>
  )

  const sections = (
    <div className={styles.lignes}>
      <div className={styles.groupe}>
        <Taille
          femmes={utilisateur.reperes_femmes}
          cm={utilisateur.taille_cm ?? null}
          demandee={hash === '#gabarit'}
        />
        <Reperes femmes={utilisateur.reperes_femmes} />
        <Rappels />
      </div>
      <div className={styles.groupe}>
        {utilisateur.est_admin && <Invitations />}
        <MotDePasse />
        <Ligne titre="Mes données" valeur="à télécharger, à restaurer">
          <p className={styles.aide}>Tout ce que l’application sait de toi, dans un fichier JSON.</p>
          <a className={styles.discret} href={`${API_URL}/api/compte/export`} download>
            Télécharger mes données
          </a>
          <Restauration />
        </Ligne>
        {!utilisateur.est_admin && <Suppression />}
      </div>
      {!large && session}
    </div>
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
            {sections}
          </div>
        ) : (
          sections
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

/** Les rappels ont leur page : la ligne y mène, et dit combien sont actifs. */
function Rappels() {
  const [reglages] = useDonnees(
    async () => exiger(await api.GET('/api/rappels/reglages'), (e) => messageErreur(e)),
    [],
  )
  const r = reglages.etat === 'pret' ? reglages.valeur : null
  const actifs = r ? [r.saisie, r.seance, r.bilan].filter(Boolean).length : 0
  return (
    <Link className={styles.versPage} to="/rappels">
      <h2>Rappels</h2>
      <span className={styles.valeur}>
        {r && (actifs === 0 ? 'aucun' : actifs === 1 ? '1 actif' : `${actifs} actifs`)}
      </span>
      <span aria-hidden="true">→</span>
    </Link>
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
    <Ligne titre="Rangs de force" valeur={coche ? 'repères femmes' : 'repères hommes'}>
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
    </Ligne>
  )
}

/** La taille, facultative : avec le poids, elle donne le titre de gabarit des Succès. */
function Taille({ femmes, cm, demandee }: { femmes: boolean; cm: number | null; demandee: boolean }) {
  const [valeur, setValeur] = useState(cm === null ? '' : String(cm))
  const [gardee, setGardee] = useState(valeur)
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null)

  async function enregistrer(evenement: FormEvent) {
    evenement.preventDefault()
    try {
      const { error, response } = await api.PUT('/api/compte/preferences', {
        body: { reperes_femmes: femmes, taille_cm: Number(valeur) },
      })
      if (response.ok) {
        setGardee(valeur)
        setMessage({ ok: true, texte: 'Taille enregistrée.' })
      } else setMessage({ ok: false, texte: messageErreur(error) })
    } catch {
      setMessage({ ok: false, texte: INJOIGNABLE })
    }
  }

  return (
    <Ligne
      titre="Mon gabarit"
      valeur={gardee ? `${gardee} cm` : 'taille à donner'}
      enAttente={valeur !== '' && valeur !== gardee}
      demandee={demandee}
    >
      <form className={styles.formulaire} onSubmit={enregistrer}>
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
    </Ligne>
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
    <Ligne
      titre="Mot de passe"
      valeur={<span aria-hidden="true">••••••••••••</span>}
      enAttente={actuel.trim() !== '' || nouveau.trim() !== ''}
    >
      <form className={styles.formulaire} onSubmit={changer}>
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
    </Ligne>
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

  // La liste compte aussi l'administrateur.
  const potes = comptes.etat === 'pret' ? comptes.valeur.length - 1 : null
  return (
    <Ligne
      titre="Mes potes"
      valeur={potes === null ? '' : potes < 1 ? 'à inviter' : potes === 1 ? '1 pote' : `${potes} potes`}
    >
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
    </Ligne>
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
    <Ligne titre="Supprimer mon compte" valeur="sans retour">
      <form className={styles.formulaire} onSubmit={supprimer}>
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
    </Ligne>
  )
}
