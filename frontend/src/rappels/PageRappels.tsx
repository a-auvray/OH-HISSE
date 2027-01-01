import { type FormEvent, useContext, useState } from 'react'
import { Link } from 'react-router'

import { api } from '../api/client'
import { messageErreur, type ProgrammeWindows, type ReglagesRappels } from '../api/types'
import { Depliant } from '../commun/Depliant'
import { exiger, useDonnees } from '../commun/useDonnees'
import compte from '../compte/Compte.module.css'
import { ContexteTheme } from '../themes/contexte'
import type { CoqueTheme } from '../themes/espacesCommuns'
import { BandeDuJour } from '../themes/large/hors-espace/BandeDuJour'
import styles from './Rappels.module.css'
import { JOURS } from './textes'

const INJOIGNABLE = 'Le serveur ne répond pas. Réessaie dans un instant.'

interface Message {
  ok: boolean
  texte: string
}

function Retour({ message }: { message: Message | null }) {
  if (!message) return null
  return (
    <p className={message.ok ? compte.succes : compte.erreur} role={message.ok ? 'status' : 'alert'}>
      {message.texte}
    </p>
  )
}

/** « Rappels » : quand, quoi, et ce qui marche quand l'appli est fermée. Commun à tous les thèmes. */
export function PageRappels({ Coque }: { Coque?: CoqueTheme }) {
  const [reglages, rechargerReglages] = useDonnees(
    async () => exiger(await api.GET('/api/rappels/reglages'), (e) => messageErreur(e)),
    [],
  )
  const [programme, rechargerProgramme] = useDonnees(
    async () => exiger(await api.GET('/api/rappels/programme'), (e) => messageErreur(e)),
    [],
  )

  const sections = (
    <>
      {reglages.etat === 'erreur' && <Retour message={{ ok: false, texte: reglages.message }} />}
      {reglages.etat === 'pret' && (
        <Reglages
          depart={reglages.valeur}
          enregistre={rechargerReglages}
          fenetrePossible={programme.etat === 'pret' && programme.valeur.disponible}
        />
      )}
      {programme.etat === 'erreur' && <Retour message={{ ok: false, texte: programme.message }} />}
      {programme.etat === 'pret' && reglages.etat === 'pret' && (
        <QuandCaMarche
          programme={programme.valeur}
          fenetre={reglages.valeur.fenetre}
          recharger={rechargerProgramme}
        />
      )}
    </>
  )

  if (Coque) {
    return (
      <Coque espace="vie-courante" titre="Rappels" onglets={[]}>
        <div className={compte.colonne}>{sections}</div>
      </Coque>
    )
  }
  return (
    <main className={compte.ecran}>
      <header className={compte.entete}>
        <h1>Rappels</h1>
        <Link className={compte.discret} to="/">
          Retour à l’accueil
        </Link>
      </header>
      {sections}
    </main>
  )
}

const HEURES = ['debut', 'fin', 'saisie_heure', 'seance_heure', 'bilan_heure'] as const

/** Le serveur donne « 08:00:00 », le champ d'heure veut « 08:00 ». */
function pourLesChamps(r: ReglagesRappels): ReglagesRappels {
  return { ...r, ...Object.fromEntries(HEURES.map((h) => [h, r[h].slice(0, 5)])) }
}

interface PropsReglages {
  depart: ReglagesRappels
  fenetrePossible: boolean
  enregistre: () => void
}

function Reglages({ depart, fenetrePossible, enregistre }: PropsReglages) {
  const [r, setR] = useState(() => pourLesChamps(depart))
  const [message, setMessage] = useState<Message | null>(null)
  const [version, setVersion] = useState(0)
  const large = useContext(ContexteTheme)?.id === 'large'

  function changer(morceau: Partial<ReglagesRappels>) {
    setMessage(null)
    setR((avant) => ({ ...avant, ...morceau }))
  }

  async function enregistrer(evenement: FormEvent) {
    evenement.preventDefault()
    try {
      const { error, response } = await api.PUT('/api/rappels/reglages', { body: r })
      if (response.ok) {
        setMessage({ ok: true, texte: 'C’est enregistré.' })
        enregistre()
        setVersion((v) => v + 1)
      } else setMessage({ ok: false, texte: messageErreur(error) })
    } catch {
      setMessage({ ok: false, texte: INJOIGNABLE })
    }
  }

  const champHeure = (nom: (typeof HEURES)[number], libelle: string, inactif = false) => (
    <input
      type="time"
      required
      aria-label={libelle}
      value={r[nom]}
      disabled={inactif}
      onChange={(e) => changer({ [nom]: e.target.value })}
    />
  )
  const interrupteur = (nom: 'saisie' | 'seance' | 'bilan' | 'fenetre', titre: string) => (
    <label className={styles.interrupteur}>
      <input type="checkbox" checked={r[nom]} onChange={(e) => changer({ [nom]: e.target.checked })} />
      <span>{titre}</span>
    </label>
  )

  return (
    <form className={compte.carte} onSubmit={enregistrer}>
      <h2>Quand te rappeler</h2>
      {/* Enregistré : les pavillons se hissent à nouveau. */}
      {large && <BandeDuJour key={version} reglages={r} />}

      <div className={styles.ligne}>
        <span>Jamais en dehors de</span>
        <span className={styles.heures}>
          {champHeure('debut', 'Début de la plage')} à {champHeure('fin', 'Fin de la plage')}
        </span>
      </div>

      <div className={styles.ligne}>
        {interrupteur('saisie', 'Poids et sommeil du jour')}
        <span className={styles.heures}>
          à {champHeure('saisie_heure', 'Heure du rappel de saisie', !r.saisie)}
        </span>
      </div>

      <div className={styles.ligne}>
        {interrupteur('seance', 'Séance prévue')}
        <span className={styles.heures}>
          à {champHeure('seance_heure', 'Heure du rappel de séance', !r.seance)}
        </span>
      </div>

      <div className={styles.ligne}>
        {interrupteur('bilan', 'Bilan de la semaine')}
        <span className={styles.heures}>
          <select
            aria-label="Jour du bilan"
            value={r.bilan_jour}
            disabled={!r.bilan}
            onChange={(e) => changer({ bilan_jour: Number(e.target.value) })}
          >
            {JOURS.map((j, i) => (
              <option key={j} value={i}>
                {j}
              </option>
            ))}
          </select>{' '}
          à {champHeure('bilan_heure', 'Heure du bilan', !r.bilan)}
        </span>
      </div>

      {fenetrePossible && (
        <div className={styles.ligne}>
          {interrupteur('fenetre', 'Appli fermée : une petite fenêtre d’Oh Hisse')}
        </div>
      )}

      <Retour message={message} />
      <button className={compte.bouton} type="submit">
        Enregistrer
      </button>
      <Depliant titre="Ce que fait chaque rappel">
        <dl className={styles.explications}>
          <div>
            <dt>Poids et sommeil</dt>
            <dd>Seulement s’il en manque un.</dd>
          </div>
          <div>
            <dt>Séance prévue</dt>
            <dd>Le jour même, avec tes charges. Rien si elle est faite, décalée ou abandonnée.</dd>
          </div>
          <div>
            <dt>Bilan</dt>
            <dd>
              {r.bilan_jour === 6
                ? 'La semaine qui se termine, du lundi au dimanche.'
                : 'La dernière semaine finie, du lundi au dimanche.'}
            </dd>
          </div>
          {fenetrePossible && (
            <div>
              <dt>Petite fenêtre</dt>
              <dd>Au lieu d’une notification de Windows. Elle reste en bas à droite jusqu’à ta réponse.</dd>
            </div>
          )}
        </dl>
      </Depliant>
      <Apercu version={version} />
    </form>
  )
}

function Apercu({ version }: { version: number }) {
  const [apercu] = useDonnees(
    async () => exiger(await api.GET('/api/rappels/apercu'), (e) => messageErreur(e)),
    [version],
  )
  if (apercu.etat !== 'pret') return null
  return (
    <Depliant className={styles.apercu} titre="Ce qu’ils diraient aujourd’hui">
      <ul>
        {apercu.valeur.map((s) => (
          <li key={s.genre}>
            <strong>{s.titre}</strong>
            {[...s.lignes, ...(s.alerte ? [s.alerte] : [])].map((l) => (
              <span key={l}>{l}</span>
            ))}
          </li>
        ))}
      </ul>
    </Depliant>
  )
}

interface PropsProgramme {
  programme: ProgrammeWindows
  /** La petite fenêtre est choisie : les notifications coupées dans Windows ne gênent plus. */
  fenetre: boolean
  recharger: () => void
}

function QuandCaMarche({ programme, fenetre, recharger }: PropsProgramme) {
  const large = useContext(ContexteTheme)?.id === 'large'
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const p = programme
  const muet = p.notifications_bloquees && !fenetre

  async function changer(action: 'activer' | 'desactiver') {
    setEnCours(true)
    setErreur(null)
    try {
      const { error, response } = await api.PUT('/api/rappels/programme', { body: { action } })
      if (!response.ok) setErreur(messageErreur(error))
    } catch {
      setErreur(INJOIGNABLE)
    }
    setEnCours(false)
    recharger()
  }

  return (
    <section className={compte.carte}>
      <h2>Ce qui marche, et quand</h2>
      <dl className={styles.situations}>
        <div data-marche="oui">
          <dt>Appli ouverte</dt>
          <dd>
            {large
              ? 'Un fanion ambre se hisse en haut de la page.'
              : 'Le rappel s’affiche en bas de l’écran.'}
          </dd>
        </div>
        <div data-marche={p.active && !muet ? 'oui' : 'non'}>
          <dt>Appli fermée</dt>
          <dd>
            {!p.disponible
              ? 'Aucun rappel : cette version n’est pas installée sur ton ordinateur.'
              : p.active
                ? muet
                  ? 'Aucun rappel : les notifications sont coupées dans Windows.'
                  : 'Le rappel s’affiche à l’écran, si l’ordinateur est allumé et ta session ouverte.'
                : 'Aucun rappel tant que le programme ci-dessous n’est pas activé.'}
          </dd>
        </div>
        <div data-marche="non">
          <dt>Ordinateur éteint ou en veille</dt>
          <dd>
            {p.active
              ? 'Aucun rappel. Au réveil, celui que tu as manqué s’affiche une fois, s’il en est encore temps.'
              : 'Aucun rappel.'}
          </dd>
        </div>
      </dl>

      {p.disponible && (
        <>
          {muet && (
            <p className={styles.avertissement} role="note">
              Les notifications sont coupées dans Windows : rien ne s’affichera. Rallume-les (Paramètres ›
              Système › Notifications), ou coche « une petite fenêtre d’Oh Hisse » ci-dessus et enregistre.
            </p>
          )}
          {p.active && !p.en_marche && (
            <p className={styles.avertissement} role="note">
              Le programme est arrêté. Relance-le, ou il repartira au prochain démarrage de Windows.
            </p>
          )}
          {p.active && !p.a_jour && (
            <p className={styles.avertissement} role="note">
              L’appli a changé depuis : mets le programme à jour.
            </p>
          )}
          {p.probleme && (
            <p className={styles.avertissement} role="note">
              Dernier souci, le {p.probleme}
            </p>
          )}
          {erreur && <Retour message={{ ok: false, texte: erreur }} />}
          {!p.active && <p>Un petit programme peut te prévenir quand l’appli est fermée.</p>}
          <div className={styles.boutons}>
            {(!p.active || !p.en_marche || !p.a_jour) && (
              <button
                className={compte.bouton}
                type="button"
                disabled={enCours}
                onClick={() => void changer('activer')}
              >
                {enCours ? 'Un instant…' : !p.active ? 'Activer' : p.a_jour ? 'Relancer' : 'Mettre à jour'}
              </button>
            )}
            {p.active && (
              <button
                className={compte.discret}
                type="button"
                disabled={enCours}
                onClick={() => void changer('desactiver')}
              >
                Désactiver
              </button>
            )}
          </div>
          <Depliant titre="Ce que ça change dans Windows">
            <p>
              {p.active
                ? 'Le petit programme démarre avec Windows. Désactiver l’arrête et retire ce qui a été ajouté.'
                : 'L’activer ajoute un raccourci « Oh Hisse - rappels » au démarrage de Windows, et le nom et l’icône d’Oh Hisse pour les notifications. Rien n’est téléchargé.'}
            </p>
          </Depliant>
        </>
      )}
    </section>
  )
}
