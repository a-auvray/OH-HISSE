import { motion } from 'motion/react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'

import { api } from '../../api/client'
import { type BlocLu, messageErreur, type ObjectifLu } from '../../api/types'
import { aujourdhui, dateCourte } from '../../commun/format'
import { exiger, useDonnees } from '../../commun/useDonnees'
import styles from './Blocs.module.css'
import { TYPES_BLOC } from './chronologie'
import { ImportBloc } from './ImportBloc'
import ui from './ui.module.css'

/** Les blocs d'entraînement : import (JSON collé ou fichier), suivi, rattachement à un objectif. */
export function Blocs() {
  const [blocs, rechargerBlocs] = useDonnees(
    async () => exiger(await api.GET('/api/streetlifting/blocs'), (e) => messageErreur(e)),
    [],
  )
  const [objectifs, rechargerObjectifs] = useDonnees(
    async () => exiger(await api.GET('/api/objectifs'), (e) => messageErreur(e)),
    [],
  )
  const listeObjectifs: ObjectifLu[] = objectifs.etat === 'pret' ? objectifs.valeur : []
  // « Rattacher un bloc » depuis un objectif : le bloc importé ira avec lui.
  const [recherche] = useSearchParams()
  const vise = listeObjectifs.find((o) => o.id === Number(recherche.get('objectif'))) ?? null

  return (
    <section className={styles.page}>
      <div className={`${ui.carte} ${styles.import}`}>
        <div>
          <h1 className={`${ui.titre} ${styles.titre}`}>Blocs</h1>
          <p className={styles.explication}>
            Les programmes qui mènent à tes objectifs : une suite de séances, répétée une ou plusieurs fois.
            La séance du jour avance à chaque séance réalisée ; les séances datées vont au calendrier.
          </p>
        </div>
        <ImportBloc
          objectif={vise}
          apresImport={() => {
            rechargerBlocs()
            rechargerObjectifs()
          }}
        />
      </div>

      {blocs.etat === 'erreur' && <p className={ui.erreur}>{blocs.message}</p>}
      {blocs.etat === 'pret' && blocs.valeur.length === 0 && (
        <p className={styles.aucun}>Aucun bloc pour l’instant.</p>
      )}

      <div className={styles.liste}>
        {blocs.etat === 'pret' &&
          blocs.valeur.map((bloc, i) => (
            <CarteBloc
              key={bloc.id}
              bloc={bloc}
              objectifs={listeObjectifs}
              rang={i}
              apresModification={rechargerBlocs}
            />
          ))}
      </div>
    </section>
  )
}

interface PropsCarte {
  bloc: BlocLu
  objectifs: ObjectifLu[]
  rang: number
  apresModification: () => void
}

function CarteBloc({ bloc, objectifs, rang, apresModification }: PropsCarte) {
  const [confirmer, setConfirmer] = useState(false)
  const chemin = { params: { path: { bloc_id: bloc.id } } }
  const avancement = bloc.seances_total ? bloc.seances_realisees / bloc.seances_total : 0

  async function modifier(corps: {
    objectif_id?: number
    detacher_objectif?: boolean
    fin?: string
    rouvrir?: boolean
  }) {
    await api.PATCH('/api/streetlifting/blocs/{bloc_id}', {
      ...chemin,
      body: { detacher_objectif: false, rouvrir: false, ...corps },
    })
    apresModification()
  }

  async function supprimer() {
    await api.DELETE('/api/streetlifting/blocs/{bloc_id}', chemin)
    apresModification()
  }

  return (
    <motion.article
      className={`${ui.carte} ${styles.bloc}`}
      data-bloc={bloc.type}
      data-actif={bloc.actif || undefined}
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: rang * 0.06 }}
    >
      <header className={styles.enteteBloc}>
        <span className={styles.type}>{TYPES_BLOC[bloc.type]}</span>
        {bloc.actif && <span className={styles.enCours}>En cours</span>}
        <span className={styles.periode}>
          {dateCourte(bloc.debut)} → {bloc.fin ? dateCourte(bloc.fin) : '…'}
        </span>
      </header>
      <h2 className={ui.titre}>{bloc.nom}</h2>

      <div className={styles.progression}>
        <div className={styles.barre}>
          <motion.span
            initial={{ scaleX: 0 }}
            animate={{ scaleX: avancement }}
            transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
          />
        </div>
        <span>
          {bloc.seances_realisees} / {bloc.seances_total} séances · {bloc.cycles} cycle
          {bloc.cycles > 1 ? 's' : ''}
        </span>
      </div>

      <ol className={styles.modeles}>
        {bloc.seances.map((s, i) => (
          <li key={i} data-type={s.type_seance}>
            <strong>{s.titre ?? s.nom}</strong>
            <span>
              {s.date ? `${dateCourte(s.date)} · ` : ''}
              {s.consigne ?? s.nom}
            </span>
          </li>
        ))}
      </ol>

      <footer className={styles.piedBloc}>
        <label className={styles.objectif}>
          <span className={ui.etiquette}>Objectif</span>
          <select
            className={ui.champ}
            value={bloc.objectif_id ?? ''}
            onChange={(e) =>
              void modifier(
                e.target.value ? { objectif_id: Number(e.target.value) } : { detacher_objectif: true },
              )
            }
          >
            <option value="">Aucun</option>
            {objectifs.map((o) => (
              <option key={o.id} value={o.id}>
                {o.titre}
              </option>
            ))}
          </select>
        </label>
        {bloc.actif && !bloc.fin && (
          <button type="button" className={ui.bouton} onClick={() => void modifier({ fin: aujourdhui() })}>
            Clore aujourd’hui
          </button>
        )}
        {bloc.fin && (
          <button type="button" className={ui.bouton} onClick={() => void modifier({ rouvrir: true })}>
            Rouvrir le bloc
          </button>
        )}
        {confirmer ? (
          <button type="button" className={`${ui.bouton} ${ui.danger}`} onClick={() => void supprimer()}>
            Confirmer (les séances restent)
          </button>
        ) : (
          <button type="button" className={ui.discret} onClick={() => setConfirmer(true)}>
            Supprimer
          </button>
        )}
      </footer>
    </motion.article>
  )
}
