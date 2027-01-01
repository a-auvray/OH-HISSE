import { type ChangeEvent, type ClipboardEvent, useEffect, useRef, useState } from 'react'

import { api } from '../../api/client'
import { type ApercuImport, type ImportFait, messageErreur, type ObjectifLu } from '../../api/types'
import { Depliant } from '../../commun/Depliant'
import { ApercuDeLImport, type Choix } from './ApercuDeLImport'
import styles from './Blocs.module.css'
import { PourIA } from './PourIA'
import ui from './ui.module.css'

const EXEMPLE = `{
  "blocs": [
    {
      "nom": "Force traction",
      "type": "force",
      "cycles": 1,
      "objectifs": [{ "exercice": "traction", "valeur_cible_kg": 55, "date_cible": "2027-03-27" }],
      "seances": [
        { "nom": "Traction lourde", "date": "2027-01-04",
          "exercices": [{ "exercice": "traction", "series": [3, 5], "reps": 3, "rpe_cible": 8 }],
          "renfo": [{ "exercice": "curl", "series": 3 }] }
      ]
    },
    {
      "nom": "Volume dips",
      "type": "volume",
      "cycles": 1,
      "seances": [
        { "nom": "Dips", "date": "2027-01-06",
          "exercices": [{ "exercice": "dips", "series": 4, "reps": 8, "charge_kg": 20 }] }
      ]
    }
  ]
}`

const PANNE = 'Le serveur ne répond pas. Réessaie dans un instant.'

/**
 * Import d'un ou plusieurs blocs en deux temps : le texte (collé, tapé ou venu d'un fichier) est lu par le
 * serveur, qui dit bloc par bloc ce qu'il ferait (ajouter, remplacer, ignorer) ; rien n'est enregistré avant
 * « Importer ». Changer un choix refait la lecture : l'aperçu montre toujours exactement ce qui sera fait.
 */
export function ImportBloc({
  apresImport,
  objectif = null,
}: {
  apresImport: () => void
  /** L'objectif depuis lequel on importe : les blocs lui sont rattachés. */
  objectif?: ObjectifLu | null
}) {
  const fichier = useRef<HTMLInputElement>(null)
  const zone = useRef<HTMLTextAreaElement>(null)
  const reponse = useRef<HTMLDivElement>(null)
  const [texte, setTexte] = useState('')
  const [apercu, setApercu] = useState<ApercuImport | null>(null)
  const [choix, setChoix] = useState<Choix>({})
  const [erreur, setErreur] = useState<string | null>(null)
  const [succes, setSucces] = useState<string | null>(null)
  const [enCours, setEnCours] = useState(false)

  // La réponse doit se voir : sur un petit écran elle serait sous la ligne de flottaison.
  useEffect(() => {
    if (apercu || erreur || succes) reponse.current?.scrollIntoView?.({ block: 'nearest' })
  }, [apercu, erreur, succes])

  function oublierLaReponse() {
    setApercu(null)
    setChoix({})
    setErreur(null)
    setSucces(null)
  }

  async function verifier(contenu: string, voulus: Choix = {}) {
    if (Object.keys(voulus).length === 0) oublierLaReponse()
    setChoix(voulus)
    if (!contenu.trim()) {
      setErreur('Rien à lire : colle le JSON de tes blocs.')
      return
    }
    setEnCours(true)
    try {
      const { data, error } = await api.POST('/api/streetlifting/blocs/import/apercu', {
        body: { texte: contenu, choix: voulus },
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
    if (!apercu) return
    setErreur(null)
    setEnCours(true)
    try {
      const { data, error } = await api.POST('/api/streetlifting/blocs/import', {
        // L'objectif choisi l'emporte sur celui que le texte décrirait pour le même mouvement.
        body: { texte, choix, objectif_id: objectif?.id ?? null },
      })
      if (!data) {
        setErreur(messageErreur(error, 'Import impossible.'))
        return
      }
      oublierLaReponse()
      setTexte('')
      setSucces(phraseDeFin(data, objectif))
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
          Ce que tu importes sera rattaché à l’objectif <strong>{objectif.titre}</strong>.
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
        <span className={ui.etiquette}>Ou colle le texte ici (Ctrl+V)</span>
        <textarea
          ref={zone}
          className={`${ui.champ} ${styles.texte}`}
          value={texte}
          rows={5}
          spellCheck={false}
          placeholder={'{ "blocs": [ … ] }'}
          onPaste={auCollage}
          onChange={(e) => {
            setTexte(e.target.value)
            oublierLaReponse()
          }}
        />
      </label>
      {texte.trim() && (
        <div className={styles.actionsTexte}>
          <button type="button" className={ui.bouton} onClick={() => void verifier(texte)} disabled={enCours}>
            {enCours ? 'Lecture…' : 'Vérifier'}
          </button>
        </div>
      )}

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
          <ApercuDeLImport
            apercu={apercu}
            enCours={enCours}
            changer={(rang, voulu) => void verifier(texte, { ...choix, [rang]: voulu })}
            importer={() => void importer()}
            annuler={oublierLaReponse}
          />
        )}
      </div>

      <PourIA />

      <Depliant titre="Ce que l’appli fait d’un programme" className={styles.format}>
        <p>
          Une suite de séances, répétée une ou plusieurs fois. La séance du jour avance à chaque séance
          réalisée ; les séances datées vont au calendrier. Une séance que tu saisis toi-même est reconnue
          d’après l’exercice et la date.
        </p>
      </Depliant>

      <Depliant titre="Le format attendu" className={styles.format}>
        <pre>{EXEMPLE}</pre>
        <p>
          Un seul bloc, une liste de blocs ou plusieurs JSON à la suite marchent aussi. Un bloc du même nom
          qu’un bloc existant le remplace, sans toucher aux séances déjà faites ; l’aperçu te laisse choisir
          autrement. Chaque bloc s’arrête après sa dernière séance : les fins peuvent être différentes.
        </p>
        <p>
          Pas besoin d’être exact : les oublis prennent une valeur par défaut, annoncée dans l’aperçu. Seul le
          nom de l’exercice compte vraiment (traction, dips, muscle-up, développé couché, soulevé de terre).
          Une ligne peut même s’écrire <code>"Traction 5x3 RPE 8"</code>.
        </p>
        <p>
          <code>objectifs</code> est facultatif : un par mouvement, chacun avec sa cible et sa date. Ils sont
          créés dans la section Objectifs et rattachés au bloc, ou retrouvés s’ils existent déjà. Cible en
          lest, ou à la barre pour le développé couché et le soulevé de terre. L’ancien format, avec un seul{' '}
          <code>objectif</code>, marche toujours.
        </p>
        <p>
          L’isolation (curl, triceps, élévations, squat) se met dans les mêmes séances, sous{' '}
          <code>renfo</code> ou parmi les exercices : seul son nombre de séries compte. Un programme va
          jusqu’à 200 séances ; avec une <code>date</code> sur chacune, mets <code>"cycles": 1</code>.
        </p>
      </Depliant>
    </>
  )
}

const citer = (noms: string[]) => noms.map((n) => `« ${n} »`).join(', ')

function phraseDeFin(fait: ImportFait, objectif: ObjectifLu | null): string {
  const ajoutes = fait.ajoutes ?? []
  const remplaces = fait.remplaces ?? []
  const retrouves = [...(objectif ? [objectif.titre] : []), ...(fait.objectifs_retrouves ?? [])]
  return [
    ajoutes.length > 0 && `Ajouté : ${citer(ajoutes)}.`,
    remplaces.length > 0 && `Remplacé, séances faites gardées : ${citer(remplaces)}.`,
    (fait.objectifs_crees ?? []).length > 0 &&
      `Objectif créé et rattaché : ${citer(fait.objectifs_crees ?? [])}.`,
    retrouves.length > 0 && `Objectif rattaché, déjà existant : ${citer([...new Set(retrouves)])}.`,
  ]
    .filter(Boolean)
    .join(' ')
}
