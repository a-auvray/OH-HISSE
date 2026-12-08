import { type ChangeEvent, type ClipboardEvent, useEffect, useRef, useState } from 'react'

import { api } from '../../api/client'
import { type ApercuBloc, messageErreur, type ObjectifLu } from '../../api/types'
import { dateCourte, nombre } from '../../commun/format'
import { METHODES } from './modules'
import styles from './Blocs.module.css'
import { TYPES_BLOC } from './chronologie'
import ui from './ui.module.css'

const EXEMPLE = `{
  "nom": "Force — cap 55 kg",
  "type": "force",
  "cycles": 6,
  "objectif": { "exercice": "traction", "valeur_cible_kg": 55, "date_cible": "2027-02-15" },
  "seances": [
    { "nom": "A — Tirage lourd",
      "exercices": [
        { "exercice": "traction", "series": [3, 5], "reps": 3, "rpe_cible": 8 },
        { "exercice": "dips", "series": 4, "reps": 3, "rpe_cible": 7.5, "methode": "cluster" }
      ] }
  ]
}`

const PANNE = 'Le serveur ne répond pas. Réessaie dans un instant.'

/**
 * Import d'un bloc en deux temps : le texte (collé, tapé ou venu d'un fichier) est lu par le serveur, qui
 * montre ce qu'il a compris, ce qu'il a deviné et ce qui bloque ; rien n'est enregistré avant « Importer ».
 */
export function ImportBloc({
  apresImport,
  objectif = null,
}: {
  apresImport: () => void
  /** L'objectif depuis lequel on importe : le bloc lui est rattaché. */
  objectif?: ObjectifLu | null
}) {
  const fichier = useRef<HTMLInputElement>(null)
  const zone = useRef<HTMLTextAreaElement>(null)
  const reponse = useRef<HTMLDivElement>(null)
  const [texte, setTexte] = useState('')
  const [apercu, setApercu] = useState<ApercuBloc | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const [succes, setSucces] = useState<string | null>(null)
  const [enCours, setEnCours] = useState(false)

  // La réponse doit se voir : sur un petit écran elle serait sous la ligne de flottaison.
  useEffect(() => {
    if (apercu || erreur || succes) reponse.current?.scrollIntoView?.({ block: 'nearest' })
  }, [apercu, erreur, succes])

  function oublierLaReponse() {
    setApercu(null)
    setErreur(null)
    setSucces(null)
  }

  async function verifier(contenu: string) {
    oublierLaReponse()
    if (!contenu.trim()) {
      setErreur('Rien à lire : colle le JSON du bloc.')
      return
    }
    setEnCours(true)
    try {
      const { data, error } = await api.POST('/api/streetlifting/blocs/apercu', {
        body: { texte: contenu },
      })
      if (data) setApercu(data)
      else setErreur(messageErreur(error, 'Lecture impossible.'))
    } catch {
      setErreur(PANNE)
    } finally {
      setEnCours(false)
    }
  }

  async function lireLePressePapiers() {
    let contenu: string
    try {
      contenu = await navigator.clipboard.readText()
    } catch {
      oublierLaReponse()
      setErreur(
        'Le navigateur ne laisse pas lire le presse-papiers : clique dans la zone de texte puis Ctrl+V.',
      )
      zone.current?.focus()
      return
    }
    setTexte(contenu)
    await verifier(contenu)
  }

  // Coller dans la zone vide lance la lecture aussitôt : un Ctrl+V suffit.
  function auCollage(evenement: ClipboardEvent<HTMLTextAreaElement>) {
    const colle = evenement.clipboardData.getData('text')
    if (texte.trim() || !colle) return
    evenement.preventDefault()
    setTexte(colle)
    void verifier(colle)
  }

  async function lireLeFichier(evenement: ChangeEvent<HTMLInputElement>) {
    const choisi = evenement.target.files?.[0]
    evenement.target.value = '' // permet de reprendre le même fichier après correction
    if (!choisi) return
    const contenu = await choisi.text()
    setTexte(contenu)
    await verifier(contenu)
  }

  async function importer() {
    if (!apercu?.bloc) return
    setErreur(null)
    setEnCours(true)
    try {
      const { data, error } = await api.POST('/api/streetlifting/blocs', {
        // L'objectif choisi l'emporte sur celui que le texte décrirait.
        body: objectif ? { ...apercu.bloc, objectif: null, objectif_id: objectif.id } : apercu.bloc,
      })
      if (!data) {
        setErreur(messageErreur(error, 'Import impossible.'))
        return
      }
      const suite = data.objectif_titre
        ? data.objectif_cree
          ? ` Objectif « ${data.objectif_titre} » créé et rattaché.`
          : ` Rattaché à l’objectif existant « ${data.objectif_titre} ».`
        : objectif
          ? ` Rattaché à l’objectif « ${objectif.titre} ».`
          : ''
      setApercu(null)
      setTexte('')
      setSucces(`« ${data.nom} » importé : ${data.seances_total} séances.${suite}`)
      apresImport()
    } catch {
      setErreur(PANNE)
    } finally {
      setEnCours(false)
    }
  }

  return (
    <>
      {objectif && (
        <p className={styles.vise}>
          Le bloc importé sera rattaché à l’objectif <strong>{objectif.titre}</strong>.
        </p>
      )}
      <div className={styles.actionsImport}>
        <button
          type="button"
          className={ui.principal}
          onClick={() => void lireLePressePapiers()}
          disabled={enCours}
        >
          Coller
        </button>
        <input
          ref={fichier}
          type="file"
          accept="application/json,.json,.txt,.md"
          hidden
          onChange={lireLeFichier}
        />
        <button
          type="button"
          className={ui.bouton}
          onClick={() => fichier.current?.click()}
          disabled={enCours}
        >
          Choisir un fichier
        </button>
      </div>

      <label className={styles.zone}>
        <span className={ui.etiquette}>Ou colle le bloc ici (Ctrl+V)</span>
        <textarea
          ref={zone}
          className={`${ui.champ} ${styles.texte}`}
          value={texte}
          rows={5}
          spellCheck={false}
          placeholder={'{ "nom": "…", "seances": [ … ] }'}
          onPaste={auCollage}
          onChange={(e) => {
            setTexte(e.target.value)
            oublierLaReponse()
          }}
        />
      </label>
      <div className={styles.actionsTexte}>
        <button
          type="button"
          className={ui.bouton}
          onClick={() => void verifier(texte)}
          disabled={enCours || !texte.trim()}
        >
          {enCours ? 'Lecture…' : 'Vérifier'}
        </button>
      </div>

      <div ref={reponse} className={styles.reponse}>
        {erreur && (
          <p className={ui.erreur} role="alert">
            {erreur}
          </p>
        )}
        {succes && (
          <p className={styles.succes} role="status">
            {succes}
          </p>
        )}
        {apercu && (
          <Apercu
            apercu={apercu}
            enCours={enCours}
            importer={() => void importer()}
            annuler={oublierLaReponse}
          />
        )}
      </div>

      <details className={styles.format}>
        <summary>Format attendu</summary>
        <pre>{EXEMPLE}</pre>
        <p>
          Pas besoin d’être exact : les oublis prennent une valeur par défaut, annoncée dans l’aperçu. Seul le
          nom de l’exercice compte vraiment (traction, dips, muscle-up, développé couché, soulevé de terre).
          Une ligne peut même s’écrire <code>"Traction 5x3 RPE 8"</code>.
        </p>
        <p>
          <code>objectif</code> est facultatif : il est créé dans la section Objectifs et rattaché au bloc, ou
          retrouvé s’il existe déjà. Cible en lest, ou à la barre pour le développé couché et le soulevé de
          terre.
        </p>
      </details>
    </>
  )
}

interface PropsApercu {
  apercu: ApercuBloc
  enCours: boolean
  importer: () => void
  annuler: () => void
}

function Apercu({ apercu, enCours, importer, annuler }: PropsApercu) {
  const { bloc, noms, avertissements, erreurs } = apercu
  const nomDe = (slug: string) => noms[slug] ?? slug

  return (
    <section className={styles.apercu} aria-label="Aperçu du bloc">
      {erreurs.map((e, i) => (
        <div key={i} className={ui.erreur} role="alert">
          <p>
            {e.ligne != null && <strong>{`Ligne ${e.ligne}, colonne ${e.colonne} : `}</strong>}
            {e.champ && <strong>{`${e.champ} : `}</strong>}
            {e.message}
          </p>
          {e.correction && <p>{e.correction}</p>}
        </div>
      ))}

      {bloc && (
        <>
          <h2 className={ui.titre}>{bloc.nom}</h2>
          <p className={styles.resume}>
            {TYPES_BLOC[bloc.type]} · {bloc.cycles} cycle{bloc.cycles > 1 ? 's' : ''} · {bloc.seances.length}{' '}
            séance{bloc.seances.length > 1 ? 's' : ''} par cycle
          </p>
          <ol className={styles.modeles}>
            {bloc.seances.map((s, i) => (
              <li key={i}>
                <strong>{s.nom}</strong>
                <span>
                  {s.exercices
                    .map((e) => {
                      const series = Array.isArray(e.series) ? `${e.series[0]}–${e.series[1]}` : e.series
                      const rpe = e.rpe_cible != null ? ` RPE ${nombre(e.rpe_cible)}` : ''
                      const methode = METHODES.find((m) => m.valeur === e.methode)?.nom.toLowerCase()
                      return `${nomDe(e.exercice)} ${series}×${e.reps}${methode ? ` ${methode}` : ''}${rpe}`
                    })
                    .join(' · ')}
                </span>
              </li>
            ))}
          </ol>
          {bloc.objectif && (
            <p className={styles.resume}>
              Objectif : {nomDe(bloc.objectif.exercice)}, {nombre(bloc.objectif.valeur_cible_kg)} kg pour le{' '}
              {dateCourte(bloc.objectif.date_cible)}
            </p>
          )}
        </>
      )}

      {avertissements.length > 0 && (
        <details className={styles.avertissements} open>
          <summary>
            {avertissements.length} point{avertissements.length > 1 ? 's' : ''} à vérifier
          </summary>
          <ul>
            {avertissements.map((a, i) => (
              <li key={i}>{a}</li>
            ))}
          </ul>
        </details>
      )}

      <div className={styles.actionsTexte}>
        {bloc && (
          <button type="button" className={ui.principal} onClick={importer} disabled={enCours}>
            Importer ce bloc
          </button>
        )}
        <button type="button" className={ui.discret} onClick={annuler}>
          Annuler
        </button>
      </div>
    </section>
  )
}
