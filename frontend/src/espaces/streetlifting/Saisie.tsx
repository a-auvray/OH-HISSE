import { motion } from 'motion/react'
import { type FormEvent, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'

import { api } from '../../api/client'
import {
  type Exercice,
  messageErreur,
  type SeanceDuJour,
  type SeanceLue,
  type SeancePrevue,
} from '../../api/types'
import { chargeSansUnite, couleurRessenti, dateLongue, kg, nombre } from '../../commun/format'
import { exiger, useDonnees } from '../../commun/useDonnees'
import {
  depuisPrevue,
  depuisSeance,
  depuisSeanceDuJour,
  type Formulaire,
  formulaireVierge,
  type Groupe,
  groupeNeuf,
  type LigneRenfo,
  MODELES,
  type Module,
  moduleDe,
  MODULES,
  nouvelleCle,
  versEcriture,
} from './formulaire'
import { ChoixProgramme, SeanceReconnue } from './ChoixProgramme'
import { LIBELLES_MODULES } from './modules'
import { SEANCE_DU_JOUR } from './onglets'
import { SectionModule } from './SectionModule'
import styles from './Saisie.module.css'
import ui from './ui.module.css'

async function chargerExercices(): Promise<Exercice[]> {
  return exiger(await api.GET('/api/streetlifting/exercices'), (e) => messageErreur(e))
}

/** Saisie (ou modification) d'une séance en trois modules facultatifs : Force, Volume, Poids de corps. */
export function Saisie() {
  const { id } = useParams()
  const etatNavigation = useLocation().state as {
    seanceDuJour?: SeanceDuJour
    prevue?: SeancePrevue
  } | null
  const naviguer = useNavigate()
  const [exercices] = useDonnees(chargerExercices, [])
  // Sans pesée, le serveur répond 404 : la saisie marche quand même, sans calcul des back-off au lest.
  const [pesee] = useDonnees(async () => (await api.GET('/api/vie-courante/poids')).data ?? null, [])
  const [formulaire, setFormulaire] = useState<Formulaire | null>(() => {
    if (id) return null
    if (etatNavigation?.prevue) return depuisPrevue(etatNavigation.prevue)
    return etatNavigation?.seanceDuJour ? depuisSeanceDuJour(etatNavigation.seanceDuJour) : formulaireVierge()
  })
  // La séance du programme que l'appli a reconnue dans celle qu'on modifie.
  const [reconnue, setReconnue] = useState<SeanceLue['programme']>(null)
  const [problemes, setProblemes] = useState<string[]>([])
  const [enCours, setEnCours] = useState(false)
  const [bilan, setBilan] = useState<SeanceLue | null>(null)
  const [confirmerSuppression, setConfirmerSuppression] = useState(false)

  // Modification : on charge la séance enregistrée.
  useEffect(() => {
    if (!id) return
    let actif = true
    api
      .GET('/api/streetlifting/seances/{seance_id}', { params: { path: { seance_id: Number(id) } } })
      .then(({ data, error }) => {
        if (!actif) return
        if (data) {
          setFormulaire(depuisSeance(data))
          setReconnue(data.programme ?? null)
        } else setProblemes([messageErreur(error, 'Séance introuvable.')])
      })
    return () => {
      actif = false
    }
  }, [id])

  if (bilan) return <Bilan seance={bilan} exercices={exercices.etat === 'pret' ? exercices.valeur : []} />
  if (exercices.etat === 'erreur') return <p className={ui.erreur}>{exercices.message}</p>
  if (!formulaire || exercices.etat !== 'pret') {
    return problemes.length ? (
      <p className={ui.erreur}>{problemes[0]}</p>
    ) : (
      <p className={ui.etiquette}>Chargement…</p>
    )
  }

  const liste = exercices.valeur
  const parId = new Map(liste.map((e) => [e.id, e]))
  const categorie = (exerciceId: number): string | undefined => parId.get(exerciceId)?.categorie
  const deCategorie = (...voulues: string[]) => liste.filter((e) => voulues.includes(e.categorie))
  // Ce que chaque module propose. Le renfo (isolation) se compte en séries seulement : il vit dans Volume.
  const choix: Record<Module, Exercice[]> = {
    force: deCategorie('principal'),
    volume: deCategorie('principal'),
    poids_de_corps: deCategorie('poids_de_corps'),
    test: deCategorie('principal'),
  }
  const renfo = deCategorie('renfo')
  const disponibles = MODULES.filter((m) => choix[m].length > 0)
  const groupesDe = (module: Module) =>
    formulaire.groupes.filter((g) => moduleDe(g, categorie(g.exercice_id)) === module)
  const presents = disponibles.filter(
    (m) => groupesDe(m).length > 0 || (m === 'volume' && formulaire.renfo.length > 0),
  )
  const modeles = MODELES.filter((m) => m.lignes.every((l) => liste.some((e) => e.slug === l.slug)))

  // --- Mises à jour immuables du formulaire ---
  const changer = (modif: Partial<Formulaire>) => setFormulaire({ ...formulaire, ...modif })
  const changerGroupe = (cle: string, modif: (g: Groupe) => Groupe) =>
    changer({ groupes: formulaire.groupes.map((g) => (g.cle === cle ? modif(g) : g)) })
  const retirerGroupe = (cle: string) => changer({ groupes: formulaire.groupes.filter((g) => g.cle !== cle) })
  const retirerModule = (module: Module) => {
    const partants = new Set(groupesDe(module).map((g) => g.cle))
    changer({
      groupes: formulaire.groupes.filter((g) => !partants.has(g.cle)),
      renfo: module === 'volume' ? [] : formulaire.renfo,
    })
  }
  const ajouter = (module: Module) => {
    const premier = choix[module][0]
    if (premier) changer({ groupes: [...formulaire.groupes, groupeNeuf(module, premier.id)] })
  }
  const ligneRenfo = (exerciceId: number): LigneRenfo => ({
    cle: nouvelleCle(),
    exercice_id: exerciceId,
    series: 3,
  })
  const poserModele = (modele: (typeof MODELES)[number]) =>
    changer({
      nom: formulaire.nom || modele.nom,
      groupes: modele.lignes.flatMap((l) => {
        const exercice = liste.find((e) => e.slug === l.slug)
        return exercice ? [groupeNeuf(l.module, exercice.id, l.series, String(l.reps))] : []
      }),
    })

  async function enregistrer(evenement: FormEvent) {
    evenement.preventDefault()
    if (!formulaire) return
    const corps = versEcriture(formulaire)
    if (Array.isArray(corps)) {
      setProblemes(corps)
      return
    }
    setEnCours(true)
    const reponse = id
      ? await api.PUT('/api/streetlifting/seances/{seance_id}', {
          params: { path: { seance_id: Number(id) } },
          body: corps,
        })
      : await api.POST('/api/streetlifting/seances', { body: corps })
    setEnCours(false)
    if (reponse.data) setBilan(reponse.data)
    else setProblemes([messageErreur(reponse.error, 'Enregistrement impossible.')])
  }

  async function supprimer() {
    if (!id) return
    await api.DELETE('/api/streetlifting/seances/{seance_id}', {
      params: { path: { seance_id: Number(id) } },
    })
    naviguer('/streetlifting')
  }

  return (
    <form
      className={styles.saisie}
      data-vide={presents.length === 0 || undefined}
      onSubmit={enregistrer}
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
              retirer={() => retirerModule(module)}
              module={module}
              groupes={groupesDe(module)}
              renfo={module === 'volume' ? formulaire.renfo : []}
              exercices={choix[module]}
              exercicesRenfo={module === 'volume' ? renfo : []}
              poidsKg={pesee.etat === 'pret' ? (pesee.valeur?.kg ?? null) : null}
              rang={(cle) => formulaire.groupes.findIndex((g) => g.cle === cle) + 1}
              changerGroupe={changerGroupe}
              retirerGroupe={retirerGroupe}
              ajouterExercice={() => ajouter(module)}
              enRenfo={(cle, exerciceId) =>
                changer({
                  groupes: formulaire.groupes.filter((g) => g.cle !== cle),
                  renfo: [...formulaire.renfo, ligneRenfo(exerciceId)],
                })
              }
              changerRenfo={(renfoModifie) => changer({ renfo: renfoModifie(formulaire.renfo) })}
              ajouterRenfo={() => {
                const premier = renfo[0]
                if (premier) changer({ renfo: [...formulaire.renfo, ligneRenfo(premier.id)] })
              }}
            />
          ) : (
            <button
              key={module}
              type="button"
              className={styles.ajout}
              data-module={module}
              onClick={() => ajouter(module)}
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
              <button key={m.nom} type="button" className={ui.bouton} onClick={() => poserModele(m)}>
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
          reconnue={reconnue}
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
              const isolation = module === 'volume' ? formulaire.renfo : []
              const series =
                groupes.reduce((n, g) => n + g.series.length, 0) + isolation.reduce((n, r) => n + r.series, 0)
              const reps = groupes.reduce(
                (n, g) => n + g.series.reduce((m, ligne) => m + (Number(ligne.reps) || 0), 0),
                0,
              )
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

        {id &&
          (confirmerSuppression ? (
            <button type="button" className={`${ui.bouton} ${ui.danger}`} onClick={() => void supprimer()}>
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
