import { motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'

import type { Exercice, SeanceLue } from '../../api/types'
import { chargeSansUnite, couleurRessenti, dateLongue, kg, nombre } from '../../commun/format'
import { attendueDe, garder, oublier, relire } from './brouillon'
import { ChoixProgramme, SeanceReconnue } from './ChoixProgramme'
import { estCommencee, estTenue, formulaireVierge } from './formulaire'
import { LIBELLES_MODULES } from './modules'
import { SEANCE_DU_JOUR } from './onglets'
import { SectionModule } from './SectionModule'
import styles from './Saisie.module.css'
import ui from './ui.module.css'
import { type ArriveeSaisie, ligneRenfo, useSaisie } from './useSaisie'

/** Saisie (ou modification) d'une séance en trois modules facultatifs : Force, Volume, Poids de corps. */
export function Saisie() {
  const arrivee = useLocation().state as ArriveeSaisie
  const neuve = !useParams().id
  // Une séance commencée se retrouve, même après être allé voir une autre page.
  const [repris] = useState(() => (neuve ? relire(attendueDe(arrivee)) : null))
  const saisie = useSaisie({ reprendre: () => repris?.formulaire ?? null })
  const { id, exercices, catalogue, formulaire, problemes, enCours, bilan, presents, groupesDe, changer } =
    saisie
  const [confirmerSuppression, setConfirmerSuppression] = useState(false)
  useEffect(() => {
    if (!neuve || !formulaire) return
    if (!bilan && estCommencee(formulaire)) garder({ formulaire, traces: new Set(), vises: {} })
    else oublier()
  }, [neuve, formulaire, bilan])

  if (bilan) return <Bilan seance={bilan} exercices={exercices.etat === 'pret' ? exercices.valeur : []} />
  if (exercices.etat === 'erreur') return <p className={ui.erreur}>{exercices.message}</p>
  if (!formulaire || !catalogue) {
    return problemes.length ? (
      <p className={ui.erreur}>{problemes[0]}</p>
    ) : (
      <p className={ui.etiquette}>Chargement…</p>
    )
  }
  const { choix, renfo, disponibles, modeles } = catalogue

  return (
    <form
      className={styles.saisie}
      data-vide={presents.length === 0 || undefined}
      data-saisie={estCommencee(formulaire) || undefined}
      onSubmit={(e) => {
        e.preventDefault()
        void saisie.enregistrer()
      }}
      noValidate
    >
      <div className={styles.groupes}>
        <h1 className={`${ui.titre} ${styles.titre}`}>
          {id ? 'Modifier la séance' : formulaire.nom || 'Nouvelle séance'}
        </h1>

        {presents.length === 0 && (
          <p className={styles.invite}>Choisis par quoi commencer. Aucun module n’est obligatoire.</p>
        )}

        {/* Les modules gardent leur place, les uns sous les autres : un bouton devient la section, et revient. */}
        {disponibles.map((module) =>
          presents.includes(module) ? (
            <SectionModule
              key={module}
              retirer={() => saisie.retirerModule(module)}
              module={module}
              groupes={groupesDe(module)}
              renfo={module === 'volume' ? formulaire.renfo : []}
              exercices={choix[module]}
              exercicesRenfo={module === 'volume' ? renfo : []}
              poidsKg={saisie.poidsKg}
              rang={(cle) => formulaire.groupes.findIndex((g) => g.cle === cle) + 1}
              changerGroupe={saisie.changerGroupe}
              retirerGroupe={saisie.retirerGroupe}
              ajouterExercice={() => saisie.ajouter(module)}
              enRenfo={saisie.enRenfo}
              changerRenfo={saisie.changerRenfo}
              ajouterRenfo={() => {
                const premier = renfo[0]
                if (premier) saisie.changerRenfo((r) => [...r, ligneRenfo(premier.id)])
              }}
            />
          ) : (
            <button
              key={module}
              type="button"
              className={styles.ajout}
              data-module={module}
              onClick={() => saisie.ajouter(module)}
            >
              <strong>+ {LIBELLES_MODULES[module].nom}</strong>
              <span>{LIBELLES_MODULES[module].aide}</span>
            </button>
          ),
        )}

        {presents.length === 0 && modeles.length > 0 && (
          <div className={styles.modeles} role="group" aria-label="Modèles de séance">
            <span className={ui.etiquette}>Ou partir d’un modèle</span>
            {modeles.map((m) => (
              <button key={m.nom} type="button" className={ui.bouton} onClick={() => saisie.poserModele(m)}>
                {m.nom}
              </button>
            ))}
          </div>
        )}
      </div>

      <aside className={`${ui.carte} ${styles.recap}`} aria-label="Récapitulatif">
        <p className={ui.etiquette}>Récapitulatif</p>

        <label className={styles.champRecap}>
          <span>Date</span>
          <input
            className={ui.champ}
            type="date"
            value={formulaire.date}
            onChange={(e) => changer({ date: e.target.value })}
          />
        </label>
        <label className={styles.champRecap}>
          <span>Nom</span>
          <input
            className={ui.champ}
            placeholder="Séance libre"
            value={formulaire.nom}
            onChange={(e) => changer({ nom: e.target.value })}
          />
        </label>

        <ChoixProgramme
          className={styles.champRecap}
          lien={formulaire}
          date={formulaire.date}
          reconnue={saisie.reconnue}
          changer={changer}
        />

        <fieldset className={styles.ressenti}>
          <legend>Ressenti global</legend>
          <div className={styles.notes}>
            {Array.from({ length: 10 }, (_, i) => i + 1).map((note) => (
              <button
                key={note}
                type="button"
                data-couleur={couleurRessenti(note)}
                aria-pressed={formulaire.ressenti === note}
                onClick={() => changer({ ressenti: formulaire.ressenti === note ? null : note })}
              >
                {note}
              </button>
            ))}
          </div>
        </fieldset>

        <label className={styles.champRecap}>
          <span>Note</span>
          <textarea
            className={ui.champ}
            rows={3}
            value={formulaire.note}
            onChange={(e) => changer({ note: e.target.value })}
          />
        </label>

        {presents.length > 0 && (
          <ul className={styles.resume}>
            {presents.map((module) => {
              const groupes = groupesDe(module)
              // L'échauffement ne compte pas, comme partout ailleurs.
              const faites = groupes.flatMap((g) =>
                g.series.filter((s) => s.typeSerie !== 'montee').map((s) => ({ g, s })),
              )
              const isolation = module === 'volume' ? formulaire.renfo : []
              const series = faites.length + isolation.reduce((n, r) => n + r.series, 0)
              // Un maintien compte pour une série, sans répétition.
              const reps = faites.reduce((n, { g, s }) => n + (estTenue(g, s) ? 0 : Number(s.reps) || 0), 0)
              return (
                <li key={module} data-module={module}>
                  <strong>{LIBELLES_MODULES[module].nom}</strong>
                  <span>
                    {series} série{series > 1 ? 's' : ''}
                    {reps > 0 && ` · ${nombre(reps)} reps`}
                  </span>
                </li>
              )
            })}
          </ul>
        )}

        {problemes.length > 0 && (
          <div className={ui.erreur} role="alert">
            {problemes.join('\n')}
          </div>
        )}

        <button className={ui.principal} type="submit" disabled={enCours}>
          {enCours ? 'Enregistrement…' : 'Valider la séance'}
        </button>

        {neuve && estCommencee(formulaire) && (
          <button
            type="button"
            className={ui.discret}
            onClick={() => saisie.setFormulaire(formulaireVierge())}
          >
            Tout effacer
          </button>
        )}
        {id &&
          (confirmerSuppression ? (
            <button
              type="button"
              className={`${ui.bouton} ${ui.danger}`}
              onClick={() => void saisie.supprimer()}
            >
              Confirmer la suppression
            </button>
          ) : (
            <button type="button" className={ui.discret} onClick={() => setConfirmerSuppression(true)}>
              Supprimer la séance
            </button>
          ))}
      </aside>
    </form>
  )
}

/** Après l'enregistrement : les 1RM estimés de la séance. */
function Bilan({ seance, exercices }: { seance: SeanceLue; exercices: Exercice[] }) {
  return (
    <motion.section
      className={`${ui.carte} ${styles.bilan}`}
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
    >
      <p className={ui.etiquette}>Séance enregistrée · {dateLongue(seance.date)}</p>
      <h2 className={ui.titre}>{seance.nom ?? 'Bien joué'}</h2>
      <SeanceReconnue programme={seance.programme} />
      {seance.records.length > 0 ? (
        <ul className={styles.records}>
          {seance.records.map((r, i) => (
            <motion.li
              key={r.exercice_id}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.25 + i * 0.12 }}
            >
              <span className={ui.etiquette}>
                1RM estimé · {exercices.find((e) => e.id === r.exercice_id)?.nom}
              </span>
              <span className={ui.chiffre}>{chargeSansUnite(r.e1rm_lest_kg, r.charge_externe)}</span>
              {!r.charge_externe && (
                <span className={styles.total}>soit {kg(r.e1rm_total_kg, 1)} avec le poids du corps</span>
              )}
            </motion.li>
          ))}
        </ul>
      ) : (
        <p className={styles.sansRecord}>
          Aucun 1RM estimé : il faut une série courte et dure, notée en RPE, et une pesée.
        </p>
      )}
      <Impact seance={seance} />
      <div className={styles.suite}>
        <Link className={ui.principal} to={SEANCE_DU_JOUR}>
          Séance suivante
        </Link>
        <Link className={ui.bouton} to="/streetlifting">
          Voir le calendrier
        </Link>
      </div>
    </motion.section>
  )
}

/** Les muscles que la séance a sollicités, du plus au moins. */
function Impact({ seance }: { seance: SeanceLue }) {
  if (!seance.impact?.length) return null
  return (
    <div className={styles.impact}>
      <p className={ui.etiquette}>Muscles sollicités (séries équivalentes)</p>
      <ul>
        {seance.impact.map((m) => (
          <li key={m.code}>
            <span>{m.nom}</span>
            <strong>{nombre(Math.round(m.series_equivalentes * 10) / 10)}</strong>
          </li>
        ))}
      </ul>
    </div>
  )
}
