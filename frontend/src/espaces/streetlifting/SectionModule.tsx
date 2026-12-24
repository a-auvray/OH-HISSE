import { motion } from 'motion/react'
import { useState } from 'react'

import type { Exercice } from '../../api/types'
import { charge, nombre } from '../../commun/format'
import { cranSuivant } from './crans'
import {
  ajusterBackoffs,
  changerPriseDeRep,
  estUnTopSet,
  type Groupe,
  type LigneRenfo,
  type LigneSerie,
  ligneVide,
  type Methode,
  type Module,
  type Prise,
  prisesParRep,
  recopier,
  RPE_POSSIBLES,
  topSetEtBackoffs,
} from './formulaire'
import { aUnePrise, LIBELLES_MODULES, METHODES, PRISES } from './modules'
import { PasAPas } from './PasAPas'
import styles from './Saisie.module.css'
import ui from './ui.module.css'

const SERIES_RENFO_MAX = 20

interface Props {
  module: Module
  groupes: Groupe[]
  renfo: LigneRenfo[]
  /** Exercices à séries détaillées proposés dans ce module. */
  exercices: Exercice[]
  /** Isolation (module Volume) : seul le nombre de séries se saisit. */
  exercicesRenfo: Exercice[]
  /** Poids du corps du jour, pour calculer les back-off d'un exercice au lest ; null si jamais pesé. */
  poidsKg: number | null
  /** Numéro d'un exercice dans la séance, pour les libellés lus à voix haute. */
  rang: (cle: string) => number
  changerGroupe: (cle: string, modif: (g: Groupe) => Groupe) => void
  retirerGroupe: (cle: string) => void
  ajouterExercice: () => void
  enRenfo: (cle: string, exerciceId: number) => void
  changerRenfo: (modif: (renfo: LigneRenfo[]) => LigneRenfo[]) => void
  ajouterRenfo: () => void
  /** Enlève le module entier (un clic de plus s'il y a déjà quelque chose de saisi). */
  retirer: () => void
}

export function SectionModule(props: Props) {
  const { module, groupes, renfo, exercicesRenfo } = props
  const { nom, aide } = LIBELLES_MODULES[module]
  const [confirmer, setConfirmer] = useState(false)
  const saisi = groupes.some((g) => g.series.some((s) => s.rpe !== '' || s.echec))

  return (
    <section className={styles.module} data-module={module} aria-label={nom}>
      <header className={styles.enteteModule}>
        <h2 className={ui.titre}>{nom}</h2>
        <p>{aide}</p>
        <button
          type="button"
          className={ui.discret}
          aria-label={confirmer ? `Confirmer : retirer ${nom}` : `Retirer le module ${nom}`}
          onClick={() => (saisi && !confirmer ? setConfirmer(true) : props.retirer())}
        >
          {confirmer ? 'Confirmer : retirer' : '✕ Fermer'}
        </button>
      </header>

      {groupes.map((groupe) => (
        <GroupeExercice key={groupe.cle} groupe={groupe} {...props} />
      ))}

      {renfo.map((ligne) => (
        <Renfo key={ligne.cle} ligne={ligne} {...props} />
      ))}

      <div className={styles.suiteModule}>
        <button type="button" className={ui.bouton} onClick={props.ajouterExercice}>
          + Exercice
        </button>
        {exercicesRenfo.length > 0 && (
          <button type="button" className={ui.bouton} onClick={props.ajouterRenfo}>
            + Isolation
          </button>
        )}
      </div>
    </section>
  )
}

function GroupeExercice({
  groupe,
  module,
  exercices,
  exercicesRenfo,
  rang,
  changerGroupe,
  retirerGroupe,
  enRenfo,
  poidsKg,
}: Props & { groupe: Groupe }) {
  const exercice = exercices.find((e) => e.id === groupe.exercice_id)
  // Charge à la barre seule (développé, soulevé) : pas de lest, pas de poids du corps.
  const externe = exercice?.charge_externe ?? false
  const auPoidsDeCorps = module === 'poids_de_corps'
  const avecPrise = aUnePrise(exercice?.slug)
  const enTest = module === 'test'
  const avecBackoff = !auPoidsDeCorps
  // La case du milieu : back-off d'ordinaire, montée en charge dans un test.
  const aPart = enTest ? ('montee' as const) : ('backoff' as const)
  const nomAPart = enTest ? 'Échauffement' : 'Back-off'
  const travail = groupe.series.filter((s) => s.typeSerie !== 'montee')
  const prevu = groupe.series.find((s) => s.prevu)?.prevu
  const numero = rang(groupe.cle)

  const changerLigne = (cle: string, modif: Partial<LigneSerie>) =>
    changerGroupe(groupe.cle, (g) => ({
      ...g,
      series: g.series.map((s) => (s.cle === cle ? { ...s, ...modif } : s)),
    }))
  const saisir = (cle: string, champ: 'reps' | 'lest', valeur: string) =>
    changerGroupe(groupe.cle, (g) => {
      const series = recopier(g.series, cle, champ, valeur)
      const duTop = champ === 'lest' && g.series[0]?.cle === cle
      return { ...g, series: duTop ? ajusterBackoffs(series, externe, poidsKg) : series }
    })
  const topSet = estUnTopSet(groupe.series)
  const dejaFait = groupe.series.some((s) => s.rpe !== '')

  return (
    <motion.fieldset
      className={`${ui.carte} ${styles.groupe}`}
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
    >
      <legend className="sr-only">Exercice {numero}</legend>
      <div className={styles.enteteGroupe}>
        <select
          className={`${ui.champ} ${styles.exercice}`}
          aria-label={`Exercice ${numero}`}
          value={groupe.exercice_id}
          onChange={(e) => {
            const choisi = Number(e.target.value)
            if (exercicesRenfo.some((x) => x.id === choisi)) enRenfo(groupe.cle, choisi)
            else {
              // Une prise n'a de sens que sur les tractions : elle ne suit pas vers un autre exercice.
              const garde = aUnePrise(exercices.find((x) => x.id === choisi)?.slug)
              changerGroupe(groupe.cle, (g) => ({
                ...g,
                exercice_id: choisi,
                series: garde ? g.series : g.series.map((s) => ({ ...s, prise: null, prises: null })),
              }))
            }
          }}
        >
          {exercices.map((e) => (
            <option key={e.id} value={e.id}>
              {e.nom}
            </option>
          ))}
          {exercicesRenfo.length > 0 && (
            <optgroup label="Isolation (séries seulement)">
              {exercicesRenfo.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.nom}
                </option>
              ))}
            </optgroup>
          )}
        </select>
        {!enTest && (
          <select
            className={ui.champ}
            aria-label={`Méthode, exercice ${numero}`}
            value={groupe.methode ?? ''}
            onChange={(e) =>
              changerGroupe(groupe.cle, (g) => ({
                ...g,
                methode: (e.target.value || null) as Methode | null,
              }))
            }
          >
            <option value="">Séries normales</option>
            {METHODES.map((m) => (
              <option key={m.valeur} value={m.valeur}>
                {m.nom}
              </option>
            ))}
          </select>
        )}
        {prevu && (
          <p className={styles.prevu}>
            Prévu : {travail.length} × {prevu.reps} · RPE {nombre(prevu.rpe)} ·{' '}
            {prevu.lest === null ? 'charge à choisir' : charge(prevu.lest, externe)}
          </p>
        )}
        {groupe.methode && (
          <p className={`${styles.prevu} ${styles.aideMethode}`}>
            {METHODES.find((m) => m.valeur === groupe.methode)?.aide} Ne compte pas dans le max estimé.
            {avecPrise &&
              groupe.methode === 'cluster' &&
              ' Prise : un bouton par répétition (P pronation, S supination, N neutre), appuie pour changer.'}
          </p>
        )}
        <button type="button" className={ui.discret} onClick={() => retirerGroupe(groupe.cle)}>
          Retirer
        </button>
      </div>

      <table className={styles.series}>
        <thead>
          <tr>
            <th scope="col">#</th>
            <th scope="col">Reps</th>
            {!auPoidsDeCorps && <th scope="col">{externe ? 'Charge (kg)' : 'Lest (kg)'}</th>}
            <th scope="col">RPE</th>
            {avecPrise && <th scope="col">Prise</th>}
            {avecBackoff && <th scope="col">{nomAPart}</th>}
            <th scope="col">Échec</th>
            <th scope="col">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {groupe.series.map((ligne, i) => (
            <tr
              key={ligne.cle}
              data-echec={ligne.echec || undefined}
              data-backoff={ligne.typeSerie === 'backoff' || undefined}
              data-montee={ligne.typeSerie === 'montee' || undefined}
            >
              <td className={styles.numero}>{i + 1}</td>
              <td>
                <PasAPas
                  nom={`Répétitions, série ${i + 1}`}
                  cran={(sens) => cranSuivant('reps', ligne.reps, sens, ligne.prevu?.reps)}
                  changer={(valeur) => saisir(ligne.cle, 'reps', valeur)}
                >
                  <input
                    className={ui.champ}
                    inputMode="numeric"
                    aria-label={`Répétitions, série ${i + 1}`}
                    value={ligne.reps}
                    onChange={(e) => saisir(ligne.cle, 'reps', e.target.value)}
                  />
                </PasAPas>
              </td>
              {!auPoidsDeCorps && (
                <td>
                  <PasAPas
                    nom={`${externe ? 'Charge' : 'Lest'}, série ${i + 1}`}
                    cran={(sens) => cranSuivant('lest', ligne.lest, sens, ligne.prevu?.lest)}
                    changer={(valeur) => saisir(ligne.cle, 'lest', valeur)}
                  >
                    <input
                      className={ui.champ}
                      inputMode="decimal"
                      aria-label={`${externe ? 'Charge' : 'Lest'}, série ${i + 1}`}
                      placeholder="0"
                      value={ligne.lest}
                      onChange={(e) => saisir(ligne.cle, 'lest', e.target.value)}
                    />
                  </PasAPas>
                </td>
              )}
              <td>
                <PasAPas
                  nom={`RPE, série ${i + 1}`}
                  cran={(sens) => cranSuivant('rpe', ligne.rpe, sens, ligne.prevu?.rpe)}
                  changer={(valeur) => changerLigne(ligne.cle, { rpe: valeur })}
                >
                  <select
                    className={ui.champ}
                    aria-label={`RPE, série ${i + 1}`}
                    value={ligne.rpe}
                    onChange={(e) => changerLigne(ligne.cle, { rpe: e.target.value })}
                  >
                    <option value="">—</option>
                    {RPE_POSSIBLES.map((r) => (
                      <option key={r} value={r}>
                        {nombre(r)}
                      </option>
                    ))}
                  </select>
                </PasAPas>
              </td>
              {avecPrise && groupe.methode === 'cluster' && ligne.typeSerie === 'travail' ? (
                <td>
                  <PrisesParRep
                    ligne={ligne}
                    serie={i + 1}
                    changer={(rep, prise) =>
                      changerGroupe(groupe.cle, (g) => ({
                        ...g,
                        series: changerPriseDeRep(g.series, ligne.cle, rep, prise),
                      }))
                    }
                  />
                </td>
              ) : (
                avecPrise && (
                  <td>
                    <select
                      className={ui.champ}
                      aria-label={`Prise, série ${i + 1}`}
                      value={ligne.prise ?? ''}
                      onChange={(e) =>
                        changerLigne(ligne.cle, { prise: (e.target.value || null) as Prise | null })
                      }
                    >
                      <option value="">—</option>
                      {PRISES.map((p) => (
                        <option key={p.valeur} value={p.valeur}>
                          {p.nom}
                        </option>
                      ))}
                    </select>
                  </td>
                )
              )}
              {avecBackoff && (
                <td>
                  <input
                    type="checkbox"
                    className={styles.coche}
                    aria-label={`${nomAPart}, série ${i + 1}`}
                    checked={ligne.typeSerie === aPart}
                    onChange={(e) =>
                      changerLigne(ligne.cle, { typeSerie: e.target.checked ? aPart : 'travail' })
                    }
                  />
                </td>
              )}
              <td>
                <input
                  type="checkbox"
                  className={styles.echec}
                  aria-label={`Échec, série ${i + 1}`}
                  checked={ligne.echec}
                  onChange={(e) => changerLigne(ligne.cle, { echec: e.target.checked })}
                />
              </td>
              <td>
                <button
                  type="button"
                  className={ui.discret}
                  aria-label={`Supprimer la série ${i + 1}`}
                  disabled={groupe.series.length === 1}
                  onClick={() =>
                    changerGroupe(groupe.cle, (g) => ({
                      ...g,
                      series: g.series.filter((s) => s.cle !== ligne.cle),
                    }))
                  }
                >
                  ✕
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className={styles.suiteModule}>
        <button
          type="button"
          className={ui.bouton}
          onClick={() =>
            changerGroupe(groupe.cle, (g) => {
              const derniere = g.series.at(-1)
              // Après des back-off, la série ajoutée en est un de plus.
              const typeSerie = derniere?.typeSerie ?? 'travail'
              return { ...g, series: [...g.series, { ...ligneVide(derniere), typeSerie }] }
            })
          }
        >
          + Série
        </button>
        {module === 'force' && !topSet && (
          <button
            type="button"
            className={ui.bouton}
            disabled={dejaFait}
            title="Une série lourde, puis trois plus légères (−10 %) qui ne comptent pas dans le 1RM"
            onClick={() =>
              changerGroupe(groupe.cle, (g) => ({
                ...g,
                series: topSetEtBackoffs(g.series, externe, poidsKg),
              }))
            }
          >
            Top set + back-off
          </button>
        )}
        {topSet && !externe && poidsKg === null && (
          <span className={styles.prevu}>Charge des back-off à saisir : aucune pesée connue.</span>
        )}
      </div>
    </motion.fieldset>
  )
}

/** Un bouton par répétition du cluster : chaque appui passe à la prise suivante. */
function PrisesParRep({
  ligne,
  serie,
  changer,
}: {
  ligne: LigneSerie
  serie: number
  changer: (rep: number, prise: Prise) => void
}) {
  const prises = prisesParRep(ligne)
  if (prises.length === 0) return <span className={styles.prevu}>—</span>
  return (
    <div className={styles.prises} role="group" aria-label={`Prises, série ${serie}`}>
      {prises.map((prise, i) => {
        const rang = PRISES.findIndex((p) => p.valeur === prise)
        const suivante = PRISES[(rang + 1) % PRISES.length] ?? PRISES[0]
        return (
          <button
            key={i}
            type="button"
            className={ui.bouton}
            aria-label={`Répétition ${i + 1} : ${PRISES[rang]?.nom.toLowerCase() ?? 'prise non précisée'}`}
            title={`Répétition ${i + 1} : ${PRISES[rang]?.nom.toLowerCase() ?? 'non précisée'}`}
            data-prise={prise ?? undefined}
            onClick={() => suivante && changer(i, suivante.valeur)}
          >
            {PRISES[rang]?.court ?? '—'}
          </button>
        )
      })}
    </div>
  )
}

function Renfo({ ligne, exercicesRenfo, changerRenfo }: Props & { ligne: LigneRenfo }) {
  const nom = exercicesRenfo.find((e) => e.id === ligne.exercice_id)?.nom ?? 'Isolation'
  const changer = (modif: Partial<LigneRenfo>) =>
    changerRenfo((renfo) => renfo.map((r) => (r.cle === ligne.cle ? { ...r, ...modif } : r)))

  return (
    <div className={`${ui.carte} ${styles.renfo}`}>
      <select
        className={`${ui.champ} ${styles.exercice}`}
        aria-label="Exercice d’isolation"
        value={ligne.exercice_id}
        onChange={(e) => changer({ exercice_id: Number(e.target.value) })}
      >
        {exercicesRenfo.map((e) => (
          <option key={e.id} value={e.id}>
            {e.nom}
          </option>
        ))}
      </select>
      <div className={styles.compteur} role="group" aria-label={`Séries de ${nom}`}>
        <button
          type="button"
          className={ui.bouton}
          aria-label="Une série de moins"
          disabled={ligne.series <= 1}
          onClick={() => changer({ series: ligne.series - 1 })}
        >
          −
        </button>
        <output>
          {ligne.series} série{ligne.series > 1 ? 's' : ''}
        </output>
        <button
          type="button"
          className={ui.bouton}
          aria-label="Une série de plus"
          disabled={ligne.series >= SERIES_RENFO_MAX}
          onClick={() => changer({ series: ligne.series + 1 })}
        >
          +
        </button>
      </div>
      <span className={styles.prevu}>Toutes proches de l’échec</span>
      <button
        type="button"
        className={ui.discret}
        onClick={() => changerRenfo((renfo) => renfo.filter((r) => r.cle !== ligne.cle))}
      >
        Retirer
      </button>
    </div>
  )
}
