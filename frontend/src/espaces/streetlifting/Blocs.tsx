import { useId, useState } from 'react'
import { useSearchParams } from 'react-router'

import { api } from '../../api/client'
import { type BlocLu, messageErreur, type ObjectifLu } from '../../api/types'
import { Depliant } from '../../commun/Depliant'
import { aujourdhui, dateCourte } from '../../commun/format'
import { exiger, useDonnees } from '../../commun/useDonnees'
import styles from './Blocs.module.css'
import { prochaineSeance } from './etatDesSeances'
import { ImportBloc } from './ImportBloc'
import { Programme } from './Programme'
import ui from './ui.module.css'

/** 0 : il court ; 1 : il va commencer ; 2 : il est fini. */
const rang = (b: BlocLu, jour: string) => (b.actif ? 0 : b.fin === null && b.debut > jour ? 1 : 2)

/**
 * Le programme dont la séance vient en premier (le même que « Séance du jour »), à égalité le plus récent.
 * Sinon celui qui va commencer, sinon le dernier fini.
 */
function ranger(blocs: readonly BlocLu[], jour: string): BlocLu[] {
  const prochaine = (b: BlocLu) => {
    const date = prochaineSeance(b, jour)?.date
    return date && date > jour ? date : jour
  }
  return [...blocs].sort((a, b) => {
    const [ra, rb] = [rang(a, jour), rang(b, jour)]
    if (ra !== rb) return ra - rb
    if (ra === 1) return a.debut.localeCompare(b.debut)
    return (
      (ra === 0 ? prochaine(a).localeCompare(prochaine(b)) : 0) ||
      b.debut.localeCompare(a.debut) ||
      b.id - a.id
    )
  })
}

function resume(b: BlocLu, jour: string): string {
  const fin = b.fin ?? b.fin_prevue
  return (
    [
      fin && `en cours, fin le ${dateCourte(fin)}`,
      `à partir du ${dateCourte(b.debut)}`,
      fin && `terminé le ${dateCourte(fin)}`,
    ][rang(b, jour)] || (b.actif ? 'en cours' : 'terminé')
  )
}

/**
 * Les programmes : d'abord celui qui court (où j'en suis, la prochaine séance, toutes les séances en lignes).
 * En ajouter un est une action à part ; sa place s'ouvre seule quand il n'y a encore rien.
 */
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
  const demande = recherche.get('objectif')
  const vise = listeObjectifs.find((o) => o.id === Number(demande)) ?? null

  const [voulu, setVoulu] = useState<boolean | null>(null)
  const vide = blocs.etat === 'pret' && blocs.valeur.length === 0
  const ajout = voulu ?? (vide || demande !== null)
  const place = useId()

  const jour = aujourdhui()
  const [principal, ...autres] = ranger(blocs.etat === 'pret' ? blocs.valeur : [], jour)

  return (
    <section className={styles.page}>
      <header className={styles.tete}>
        <h1 className={vide || blocs.etat === 'erreur' ? styles.grandTitre : 'sr-only'}>Blocs</h1>
        {!vide && (
          <button
            type="button"
            className={`${ui.bouton} ${styles.ajouter}`}
            aria-expanded={ajout}
            aria-controls={place}
            onClick={() => setVoulu(!ajout)}
          >
            {ajout ? 'Fermer' : '+ Ajouter un programme'}
          </button>
        )}
      </header>

      {blocs.etat === 'erreur' && (
        <p className={ui.erreur} role="alert">
          {blocs.message}
        </p>
      )}

      {/* Toujours là, même fermée : un texte collé ne se perd pas si on referme par mégarde. */}
      <section id={place} className={styles.import} aria-label="Ajouter un programme" hidden={!ajout}>
        <h2 className={styles.sousTitre}>Ajouter un programme</h2>
        {vide && (
          <p className={styles.explication}>
            Aucun programme pour l’instant. Un programme est une suite de séances qui mène à tes objectifs.
          </p>
        )}
        <ImportBloc
          objectif={vise}
          apresImport={() => {
            setVoulu(true) // Ce qui vient d'être fait se lit ici.
            rechargerBlocs()
            rechargerObjectifs()
          }}
        />
      </section>

      {principal && (
        <Programme
          key={principal.id}
          bloc={principal}
          objectifs={listeObjectifs}
          apresModification={rechargerBlocs}
        />
      )}

      {autres.length > 0 && (
        <section className={styles.autres} aria-label="Autres programmes">
          <h2 className={styles.sousTitre}>Autres programmes</h2>
          {autres.map((bloc) => (
            <Depliant key={bloc.id} className={styles.ligne} titre={bloc.nom} apercu={resume(bloc, jour)}>
              <Programme bloc={bloc} objectifs={listeObjectifs} apresModification={rechargerBlocs} replie />
            </Depliant>
          ))}
        </section>
      )}
    </section>
  )
}
