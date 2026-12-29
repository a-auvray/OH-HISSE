import { useState } from 'react'

import { api } from '../../api/client'
import { type BlocLu, messageErreur, type ObjectifLu } from '../../api/types'
import { Depliant } from '../../commun/Depliant'
import { aujourdhui, dateCourte } from '../../commun/format'
import styles from './Blocs.module.css'
import { TYPES_BLOC } from './chronologie'
import ui from './ui.module.css'

/** Ce qu'on règle rarement sur un programme : ses objectifs, sa fin, sa version, sa suppression. */
export function ReglagesBloc({
  bloc,
  objectifs,
  apresModification,
}: {
  bloc: BlocLu
  objectifs: ObjectifLu[]
  apresModification: () => void
}) {
  const [confirmer, setConfirmer] = useState(false)
  const [retour, setRetour] = useState<'demande' | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const chemin = { params: { path: { bloc_id: bloc.id } } }
  const lies = bloc.objectifs_ids.flatMap((id) => objectifs.find((o) => o.id === id) ?? [])
  const fin = bloc.fin ?? bloc.fin_prevue

  async function envoyer(appel: Promise<{ error?: unknown }>, defaut: string): Promise<boolean> {
    try {
      const { error } = await appel
      setErreur(error ? messageErreur(error, defaut) : null)
      if (error) return false
    } catch {
      setErreur('Le serveur ne répond pas. Réessaie dans un instant.')
      return false
    }
    apresModification()
    return true
  }

  const modifier = (corps: { objectifs_ids?: number[]; fin?: string; rouvrir?: boolean }) =>
    envoyer(
      api.PATCH('/api/streetlifting/blocs/{bloc_id}', { ...chemin, body: { rouvrir: false, ...corps } }),
      'Changement impossible.',
    )

  async function revenir() {
    if (await envoyer(api.POST('/api/streetlifting/blocs/{bloc_id}/revenir', chemin), 'Retour impossible.'))
      setRetour(null)
  }

  return (
    <Depliant
      className={styles.reglages}
      titre="Régler ce programme"
      apercu={
        lies.length > 0 ? `pour ${lies.map((o) => `« ${o.titre} »`).join(', ')}` : 'aucun objectif rattaché'
      }
    >
      <p className={styles.precisions}>
        {TYPES_BLOC[bloc.type]}, du {dateCourte(bloc.debut)}
        {fin ? ` au ${dateCourte(fin)}` : ', sans date de fin'}, {bloc.cycles} cycle
        {bloc.cycles > 1 ? 's' : ''}
      </p>

      <ObjectifsDuBloc
        lies={lies}
        rattaches={bloc.objectifs_ids}
        objectifs={objectifs}
        changer={(ids) => void modifier({ objectifs_ids: ids })}
      />

      {bloc.remplacee_le && (
        <div className={styles.retour}>
          <span>Remplacé par un import le {dateCourte(bloc.remplacee_le.slice(0, 10))}.</span>
          {retour === 'demande' ? (
            <>
              <button type="button" className={ui.bouton} onClick={() => void revenir()}>
                Confirmer le retour
              </button>
              <button type="button" className={ui.discret} onClick={() => setRetour(null)}>
                Garder celui-ci
              </button>
            </>
          ) : (
            <button type="button" className={ui.discret} onClick={() => setRetour('demande')}>
              Revenir à la version d’avant
            </button>
          )}
        </div>
      )}

      {erreur && (
        <p className={ui.erreur} role="alert">
          {erreur}
        </p>
      )}

      <div className={styles.piedBloc}>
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
          <button
            type="button"
            className={`${ui.bouton} ${ui.danger}`}
            onClick={() =>
              void envoyer(
                api.DELETE('/api/streetlifting/blocs/{bloc_id}', chemin),
                'Suppression impossible.',
              )
            }
          >
            Confirmer (les séances restent)
          </button>
        ) : (
          <button type="button" className={ui.discret} onClick={() => setConfirmer(true)}>
            Supprimer
          </button>
        )}
      </div>
    </Depliant>
  )
}

/** Les objectifs du bloc, un par mouvement : en choisir un autre du même mouvement remplace le premier. */
function ObjectifsDuBloc({
  lies,
  rattaches,
  objectifs,
  changer,
}: {
  lies: ObjectifLu[]
  rattaches: number[]
  objectifs: ObjectifLu[]
  changer: (ids: number[]) => void
}) {
  const libres = objectifs.filter((o) => !rattaches.includes(o.id))

  return (
    <div className={styles.objectifs}>
      <span className={styles.precisions}>Objectifs, un par mouvement</span>
      {lies.length > 0 && (
        <ul>
          {lies.map((o) => (
            <li key={o.id}>
              <span>{o.titre}</span>
              <button
                type="button"
                className={ui.discret}
                aria-label={`Détacher ${o.titre}`}
                onClick={() => changer(rattaches.filter((id) => id !== o.id))}
              >
                Détacher
              </button>
            </li>
          ))}
        </ul>
      )}
      {libres.length > 0 && (
        <select
          className={ui.champ}
          aria-label="Rattacher un objectif"
          value=""
          onChange={(e) => {
            const choisi = libres.find((o) => o.id === Number(e.target.value))
            if (!choisi) return
            const autres = lies.filter((o) => o.exercice_id !== choisi.exercice_id)
            changer([...autres.map((o) => o.id), choisi.id])
          }}
        >
          <option value="">{lies.length ? 'Rattacher un autre objectif…' : 'Rattacher un objectif…'}</option>
          {libres.map((o) => (
            <option key={o.id} value={o.id}>
              {o.titre}
            </option>
          ))}
        </select>
      )}
    </div>
  )
}
