import { motion } from 'motion/react'
import { use, useState } from 'react'
import { useSearchParams } from 'react-router'

import { api } from '../../api/client'
import { type BlocLu, messageErreur, type ObjectifLu } from '../../api/types'
import { aujourdhui, dateCourte } from '../../commun/format'
import { exiger, useDonnees } from '../../commun/useDonnees'
import { ContexteTheme } from '../../themes/contexte'
import { Filin } from '../../themes/large/pieces/Filin'
import styles from './Blocs.module.css'
import { SEANCES_VISIBLES, TYPES_BLOC } from './chronologie'
import { placeDuJour, seancesDuModele } from './etatDesSeances'
import { ImportBloc } from './ImportBloc'
import { Point } from './Point'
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
            La séance du jour avance à chaque séance réalisée ; les séances datées vont au calendrier. Une
            séance que tu saisis toi-même est reconnue d’après l’exercice et la date.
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
  const [retour, setRetour] = useState<'demande' | { erreur: string } | null>(null)
  const chemin = { params: { path: { bloc_id: bloc.id } } }
  const avancement = bloc.seances_total ? bloc.seances_realisees / bloc.seances_total : 0
  const large = use(ContexteTheme)?.id === 'large'
  // De quoi placer chaque séance sur une ligne de temps : un thème la dessine, les autres gardent la liste.
  const placees = seancesDuModele(bloc, aujourdhui())
  const jour = placeDuJour(placees, aujourdhui())

  /** « Faite le 12 déc. · » : pour vérifier d'un coup d'œil ce que l'appli a reconnu. */
  const faiteLe = (rang_modele: number) => {
    const dates = (bloc.faites ?? [])
      .filter((f) => f.rang_modele === rang_modele)
      .map((f) => dateCourte(f.date))
    return dates.length ? (
      <b>
        Faite le {dates.join(', ')}
        <Point />
      </b>
    ) : null
  }

  /** « décalée, prévue le 23 déc. · » : le programme importé, lui, n'a pas bougé. */
  const changement = (rang_modele: number) => {
    const c = (bloc.changements ?? []).find((x) => x.rang_modele === rang_modele)
    if (!c) return null
    return (
      <b>
        {c.abandonnee
          ? 'abandonnée'
          : `décalée${c.prevue_le ? `, prévue le ${dateCourte(c.prevue_le)}` : ''}`}
        <Point />
      </b>
    )
  }

  async function modifier(corps: { objectifs_ids?: number[]; fin?: string; rouvrir?: boolean }) {
    await api.PATCH('/api/streetlifting/blocs/{bloc_id}', {
      ...chemin,
      body: { rouvrir: false, ...corps },
    })
    apresModification()
  }

  async function revenir() {
    const { error } = await api.POST('/api/streetlifting/blocs/{bloc_id}/revenir', chemin)
    setRetour(error ? { erreur: messageErreur(error, 'Retour impossible.') } : null)
    if (!error) apresModification()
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
          {dateCourte(bloc.debut)} →{' '}
          {bloc.fin ? dateCourte(bloc.fin) : bloc.fin_prevue ? dateCourte(bloc.fin_prevue) : '…'}
        </span>
      </header>
      <h2 className={ui.titre}>{bloc.nom}</h2>

      <div className={styles.progression}>
        {large ? (
          <Filin part={avancement} />
        ) : (
          <div className={styles.barre}>
            <motion.span
              initial={{ scaleX: 0 }}
              animate={{ scaleX: avancement }}
              transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
            />
          </div>
        )}
        <span>
          {bloc.seances_realisees} / {bloc.seances_total} séances
          <Point />
          {bloc.cycles} cycle
          {bloc.cycles > 1 ? 's' : ''}
        </span>
      </div>

      {(bloc.adaptations ?? []).length > 0 && (
        <ul className={styles.adaptations} aria-label="Ce que tes séances changent à la suite">
          {(bloc.adaptations ?? []).map((phrase) => (
            <li key={phrase}>{phrase}</li>
          ))}
        </ul>
      )}

      <div
        className={styles.frise}
        data-en-route={jour === null ? undefined : ''}
        style={{ ['--n' as string]: Math.max(1, bloc.seances.length), ['--jour' as string]: jour ?? 0 }}
      >
        <ol className={styles.modeles} data-long={bloc.seances.length > SEANCES_VISIBLES || undefined}>
          {bloc.seances.map((s, i) => (
            <li
              key={i}
              data-type={s.type_seance}
              data-etat={placees[i]?.etat}
              data-jour={placees[i]?.date ? dateCourte(placees[i].date) : undefined}
              style={{ ['--x' as string]: placees[i]?.x, ['--pile' as string]: placees[i]?.pile }}
            >
              <strong>{s.titre ?? s.nom}</strong>
              <span>
                {faiteLe(i)}
                {s.date && (
                  <span className={styles.prevu}>
                    {dateCourte(s.date)}
                    <Point />
                  </span>
                )}
                {changement(i)}
                {s.consigne ?? s.nom}
              </span>
            </li>
          ))}
        </ol>
      </div>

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
          {retour !== null && typeof retour === 'object' && (
            <p className={ui.erreur} role="alert">
              {retour.erreur}
            </p>
          )}
        </div>
      )}

      <footer className={styles.piedBloc}>
        <ObjectifsDuBloc
          rattaches={bloc.objectifs_ids}
          objectifs={objectifs}
          changer={(ids) => void modifier({ objectifs_ids: ids })}
        />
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

/** Les objectifs du bloc, un par mouvement : en choisir un autre du même mouvement remplace le premier. */
function ObjectifsDuBloc({
  rattaches,
  objectifs,
  changer,
}: {
  rattaches: number[]
  objectifs: ObjectifLu[]
  changer: (ids: number[]) => void
}) {
  const lies = rattaches.flatMap((id) => objectifs.find((o) => o.id === id) ?? [])
  const libres = objectifs.filter((o) => !rattaches.includes(o.id))

  return (
    <div className={styles.objectifs}>
      <span className={ui.etiquette}>Objectifs, un par mouvement</span>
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
