import type { ApercuDUnBloc, ApercuImport } from '../../api/types'
import { Depliant } from '../../commun/Depliant'
import { dateCourte, nombre } from '../../commun/format'
import styles from './Blocs.module.css'
import { SEANCES_VISIBLES, TYPES_BLOC } from './chronologie'
import { consignesEnMots, parSerie } from './execution'
import { METHODES } from './modules'
import { Point } from './Point'
import ui from './ui.module.css'

/** Place du bloc dans le texte → ce qu'on en fait (un nombre : le bloc à remplacer). */
export type Choix = Record<string, 'ajouter' | 'ignorer' | number>

type Probleme = ApercuImport['erreurs'][number]

const ACTIONS = { ajouter: 'Ajouté', remplacer: 'Remplacé', ignorer: 'Ignoré' } as const

interface Props {
  apercu: ApercuImport
  enCours: boolean
  changer: (rang: number, voulu: Choix[string]) => void
  importer: () => void
  annuler: () => void
}

const accord = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`

/** Ce que l'import ferait, bloc par bloc. Rien n'est enregistré tant qu'on n'a pas confirmé. */
export function ApercuDeLImport({ apercu, enCours, changer, importer, annuler }: Props) {
  const aFaire = apercu.blocs.filter((b) => b.action !== 'ignorer').length

  return (
    <section className={styles.apercu} aria-label="Aperçu de l’import">
      <Problemes problemes={apercu.erreurs} />
      {apercu.erreurs.length > 0 && apercu.blocs.length > 0 && (
        <p className={styles.resume}>Une partie du texte n’a pas pu être lue. Le reste est ci-dessous.</p>
      )}

      {apercu.blocs.map((b, i) => (
        <UnBloc key={i} lu={b} rang={i} apercu={apercu} enCours={enCours} changer={changer} />
      ))}

      {apercu.blocs.length > 0 && apercu.inchanges.length > 0 && (
        <p className={styles.resume}>
          Pas dans ce texte, donc gardé tel quel : {apercu.inchanges.map((b) => `« ${b.nom} »`).join(', ')}.
        </p>
      )}
      <Avertissements liste={apercu.avertissements} />

      <div className={styles.actionsTexte}>
        {apercu.blocs.length > 0 && (
          <button type="button" className={ui.principal} onClick={importer} disabled={enCours || !aFaire}>
            {aFaire === 0
              ? 'Rien à importer'
              : aFaire === 1
                ? 'Importer ce bloc'
                : `Importer les ${aFaire} blocs`}
          </button>
        )}
        <button type="button" className={ui.discret} onClick={annuler}>
          Annuler
        </button>
      </div>
    </section>
  )
}

function Problemes({ problemes }: { problemes: Probleme[] }) {
  return problemes.map((e, i) => (
    <div key={i} className={ui.erreur} role="alert">
      <p>
        {e.ligne != null && <strong>{`Ligne ${e.ligne}, colonne ${e.colonne} : `}</strong>}
        {e.champ && <strong>{`${e.champ} : `}</strong>}
        {e.message}
      </p>
      {e.correction && <p>{e.correction}</p>}
    </div>
  ))
}

function Avertissements({ liste }: { liste: string[] }) {
  if (liste.length === 0) return null
  return (
    <details className={styles.avertissements} open>
      <summary>{accord(liste.length, 'point')} à vérifier</summary>
      <ul>
        {liste.map((a, i) => (
          <li key={i}>{a}</li>
        ))}
      </ul>
    </details>
  )
}

function UnBloc({
  lu,
  rang,
  apercu,
  enCours,
  changer,
}: { lu: ApercuDUnBloc; rang: number } & Pick<Props, 'apercu' | 'enCours' | 'changer'>) {
  const { bloc, bilan, existant } = lu
  const nomDe = (slug: string) => apercu.noms[slug] ?? slug
  if (!bloc) {
    return (
      <article className={styles.blocLu} data-action="ignorer">
        <h2 className={ui.titre}>Bloc {rang + 1} illisible</h2>
        <Problemes problemes={lu.erreurs} />
        <Avertissements liste={lu.avertissements} />
      </article>
    )
  }

  const dates = bloc.seances.flatMap((s) => (s.date ? [s.date_fin ?? s.date] : [])).sort()
  const identique = lu.action === 'ignorer' && existant !== null
  const valeur = lu.action === 'remplacer' && existant ? String(existant.id) : lu.action
  return (
    <article className={styles.blocLu} data-action={lu.action} aria-label={bloc.nom}>
      <header className={styles.enteteLu}>
        <h2 className={ui.titre}>{bloc.nom}</h2>
        <label>
          <span className={ui.etiquette}>À l’import</span>
          <select
            className={ui.champ}
            value={valeur}
            disabled={enCours}
            onChange={(e) => {
              const v = e.target.value
              changer(rang, v === 'ajouter' || v === 'ignorer' ? v : Number(v))
            }}
          >
            <option value="ajouter">Ajouter</option>
            {apercu.existants.map((b) => (
              <option key={b.id} value={b.id}>
                Remplacer « {b.nom} »
              </option>
            ))}
            <option value="ignorer">Ignorer</option>
          </select>
        </label>
      </header>
      <p className={styles.resume}>
        <b className={styles.action}>{identique ? 'Déjà dans l’appli' : ACTIONS[lu.action]}</b>
        <Point />
        {TYPES_BLOC[bloc.type]}
        <Point />
        {(bloc.cycles ?? 1) > 1
          ? `${bloc.cycles} cycles de ${accord(bloc.seances.length, 'séance')}`
          : accord(bloc.seances.length, 'séance')}
        {dates.length > 0 && (
          <>
            <Point />
            jusqu’au {dateCourte(dates[dates.length - 1]!)}
          </>
        )}
      </p>
      {bilan && (
        <ul className={styles.bilan} aria-label="Ce qui change">
          {bilan.faites > 0 && (
            <li>
              {accord(bilan.faites, 'séance')} déjà faite{bilan.faites > 1 ? 's' : ''} : on n’y touche pas
            </li>
          )}
          {bilan.inchangees > 0 && <li>{accord(bilan.inchangees, 'séance')} sans changement</li>}
          {bilan.modifiees > 0 && (
            <li>
              {accord(bilan.modifiees, 'séance')} modifiée{bilan.modifiees > 1 ? 's' : ''}
            </li>
          )}
          {bilan.ajoutees > 0 && <li>{accord(bilan.ajoutees, 'séance')} en plus</li>}
          {(bilan.retirees ?? []).length > 0 && (
            <li>
              {accord((bilan.retirees ?? []).length, 'séance')} en moins : {(bilan.retirees ?? []).join(', ')}
            </li>
          )}
        </ul>
      )}
      {(bloc.objectifs ?? []).length > 0 && (
        <ul className={styles.objectifsLus} aria-label="Objectifs du bloc">
          {(bloc.objectifs ?? []).map((o) => (
            <li key={o.exercice}>
              Objectif : {nomDe(o.exercice)}, {nombre(o.valeur_cible_kg)} kg pour le{' '}
              {dateCourte(o.date_cible)}
            </li>
          ))}
        </ul>
      )}
      <Problemes problemes={lu.erreurs} />
      <Avertissements liste={lu.avertissements} />
      <Depliant titre="Les séances" apercu={bloc.seances.length} ouvert={apercu.blocs.length === 1}>
        <ol className={styles.modeles} data-long={bloc.seances.length > SEANCES_VISIBLES || undefined}>
          {bloc.seances.map((s, i) => (
            <li key={i}>
              <strong>{s.nom}</strong>
              <span>
                {s.date && (
                  <>
                    {dateCourte(s.date)}
                    <Point />
                  </>
                )}
                {[
                  ...(s.exercices ?? []).map((e) => {
                    const series = Array.isArray(e.series) ? `${e.series[0]}–${e.series[1]}` : e.series
                    const rpe = e.rpe_cible != null ? ` RPE ${nombre(e.rpe_cible)}` : ''
                    const methode = METHODES.find((m) => m.valeur === e.methode)?.nom.toLowerCase()
                    const comment = [e.echauffement && 'échauffement', methode, ...consignesEnMots(e)].filter(
                      Boolean,
                    )
                    return `${nomDe(e.exercice)} ${series}×${parSerie(e)}${comment.length ? ` (${comment.join(', ')})` : ''}${rpe}`
                  }),
                  ...(s.renfo ?? []).map(
                    (r) =>
                      `${nomDe(r.exercice)} ${r.series} séries${r.reps ? ` de ${r.reps}` : ''}${r.echauffement ? ' (échauffement)' : ''}`,
                  ),
                ].join(' · ')}
              </span>
            </li>
          ))}
        </ol>
      </Depliant>
    </article>
  )
}
