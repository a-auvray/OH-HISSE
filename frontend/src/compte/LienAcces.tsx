import {
  type ComponentType,
  type FormEvent,
  lazy,
  type ReactNode,
  Suspense,
  useContext,
  useEffect,
  useState,
} from 'react'

import { api } from '../api/client'
import { messageErreur } from '../api/types'
import { ContexteTheme } from '../themes/contexte'
import styles from './Compte.module.css'

export type UsageLien = 'invitation' | 'reinitialisation'

const LIEN_INCOMPLET = 'Ce lien est incomplet : recopie-le en entier.'
const INJOIGNABLE = 'Le serveur ne répond pas. Réessaie dans un instant.'

interface PropsFacade {
  lignes: readonly string[]
  place?: 'sous' | 'cote'
  children: ReactNode
}

const Facade: ComponentType<PropsFacade> = ({ lignes, children }) => (
  <main className={styles.ecran}>
    <header className={styles.entete}>
      <h1>{lignes.join(' ')}</h1>
    </header>
    {children}
  </main>
)

// Dans Le large, on arrive déjà sur la côte (comme à la connexion) ; si le morceau manque, la page simple suffit.
const SurLaMer = lazy((): Promise<{ default: ComponentType<PropsFacade> }> =>
  import('../themes/large/hors-espace/SurLaMer').catch(() => ({ default: Facade })),
)

/**
 * Page ouverte par un lien à usage unique : créer son compte (invitation), ou choisir un nouveau mot de passe.
 * Le jeton est dans le fragment de l'adresse (après `#`), que le navigateur n'envoie jamais au serveur : il
 * n'apparaît donc dans aucun journal.
 */
export function LienAcces({
  usage,
  entrer = () => window.location.assign('/'),
}: {
  usage: UsageLien
  /** Ouvre l'application une fois la session créée (remplacé dans les tests). */
  entrer?: () => void
}) {
  const [jeton] = useState(() => window.location.hash.slice(1))
  const [controle, setControle] = useState<'en-cours' | 'valide' | { refus: string }>(
    jeton.length < 20 ? { refus: LIEN_INCOMPLET } : 'en-cours',
  )
  const [nom, setNom] = useState('')
  const [email, setEmail] = useState('')
  const [motDePasse, setMotDePasse] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const [envoi, setEnvoi] = useState(false)
  const invitation = usage === 'invitation'
  const themes = useContext(ContexteTheme)
  const Page = themes?.id === 'large' && themes.theme ? SurLaMer : Facade

  useEffect(() => {
    if (jeton.length < 20) return
    let actif = true
    api
      .POST('/api/auth/lien', { body: { jeton, usage } })
      .then(({ error, response }) => {
        if (actif) setControle(response.ok ? 'valide' : { refus: messageErreur(error, INJOIGNABLE) })
      })
      .catch(() => {
        if (actif) setControle({ refus: INJOIGNABLE })
      })
    return () => {
      actif = false
    }
  }, [jeton, usage])

  async function envoyer(evenement: FormEvent) {
    evenement.preventDefault()
    if (motDePasse !== confirmation) {
      setErreur('Les deux mots de passe diffèrent.')
      return
    }
    setEnvoi(true)
    setErreur(null)
    try {
      const reponse = invitation
        ? await api.POST('/api/auth/inscription', {
            body: { jeton, email, nom_affiche: nom, mot_de_passe: motDePasse },
          })
        : await api.POST('/api/auth/reinitialisation', { body: { jeton, mot_de_passe: motDePasse } })
      if (reponse.data) entrer()
      else setErreur(messageErreur(reponse.error))
    } catch {
      setErreur(INJOIGNABLE)
    }
    setEnvoi(false)
  }

  return (
    <Suspense fallback={null}>
      <Page lignes={invitation ? ['Bienvenue', 'à bord'] : ['Nouveau', 'mot de passe']} place="cote">
        {controle === 'en-cours' && (
          <p className={styles.aide} data-encre="clair">
            Vérification du lien…
          </p>
        )}

        {typeof controle === 'object' && (
          <div className={styles.carte} data-lien>
            <p className={styles.erreur} role="alert">
              {controle.refus}
            </p>
            <a className={styles.discret} href="/">
              Aller à la connexion
            </a>
          </div>
        )}

        {controle === 'valide' && (
          <form className={styles.carte} data-lien onSubmit={envoyer}>
            {invitation && (
              <>
                <p className={styles.aide}>
                  Tes séances, tes sorties et ton poids restent privés : personne d’autre ne les voit.
                </p>
                <label className={styles.champ}>
                  <span data-encre="clair">Nom affiché</span>
                  <input required maxLength={40} value={nom} onChange={(e) => setNom(e.target.value)} />
                </label>
                <label className={styles.champ}>
                  <span data-encre="clair">Email</span>
                  <input
                    type="email"
                    autoComplete="username"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </label>
              </>
            )}
            <label className={styles.champ}>
              <span data-encre="clair">Mot de passe (12 caractères au moins)</span>
              <input
                type="password"
                autoComplete="new-password"
                required
                minLength={12}
                value={motDePasse}
                onChange={(e) => setMotDePasse(e.target.value)}
              />
            </label>
            <label className={styles.champ}>
              <span data-encre="clair">Confirmation</span>
              <input
                type="password"
                autoComplete="new-password"
                required
                value={confirmation}
                onChange={(e) => setConfirmation(e.target.value)}
              />
            </label>
            {erreur && (
              <p className={styles.erreur} role="alert">
                {erreur}
              </p>
            )}
            <button className={styles.bouton} type="submit" disabled={envoi}>
              {invitation ? 'Créer mon compte' : 'Changer le mot de passe'}
            </button>
          </form>
        )}
      </Page>
    </Suspense>
  )
}
