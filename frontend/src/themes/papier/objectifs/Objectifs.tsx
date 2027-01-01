import { SupprimerSur } from '../../../commun/SupprimerSur'
import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { Link } from 'react-router'

import type { ObjectifLu } from '../../../api/types'
import { CibleRevueCourte } from '../../../espaces/objectifs/CibleRevue'
import { Explications } from '../../../espaces/objectifs/Explications'
import { compteARebours, resteAFaire } from '../../../espaces/objectifs/reste'
import { chargeSansUnite, dateCourte, dateLongue, nombre } from '../../../commun/format'
import { useObjectifs } from '../../../espaces/objectifs/useObjectifs'
import { Drisse } from './Drisse'
import { FormulaireObjectif } from './FormulaireObjectif'
import styles from './Objectifs.module.css'

const EXPO = [0.16, 1, 0.3, 1] as const

/** La réponse de la page, en une phrase. */
function manque(o: ObjectifLu): string {
  const reste = resteAFaire(o)
  return typeof reste === 'number' ? `Il te manque ${nombre(reste)} kg` : (reste ?? 'Pas encore estimé')
}

/**
 * Les objectifs, version Papier : chacun est une drisse qu'on hisse vers sa
 * cible. Le principal est grand, avec sa fiche ; les autres alignés à côté.
 */
export function ObjectifsPapier() {
  const {
    objectifs,
    exercices,
    liste,
    principal,
    autres,
    recharger,
    changerStatut,
    mettreEnAvant,
    supprimer,
  } = useObjectifs()
  const [formulaireOuvert, setFormulaireOuvert] = useState(false)

  return (
    <div className={styles.page}>
      <div className={styles.barre}>
        <button type="button" className={styles.bouton} onClick={() => setFormulaireOuvert((v) => !v)}>
          {formulaireOuvert ? 'Fermer' : '+ Nouvel objectif'}
        </button>
      </div>

      <AnimatePresence>
        {formulaireOuvert && exercices.etat === 'pret' && (
          <FormulaireObjectif
            exercices={exercices.valeur}
            premier={liste.length === 0}
            apresCreation={() => {
              setFormulaireOuvert(false)
              recharger()
            }}
          />
        )}
      </AnimatePresence>

      {objectifs.etat === 'erreur' && <p className={styles.erreur}>{objectifs.message}</p>}

      {objectifs.etat === 'pret' && !principal && !formulaireOuvert && (
        <section className={styles.vide}>
          <h2>Fixe un cap.</h2>
          <p>
            Un max, une compétition : l’objectif structure les blocs qui y mènent, et sa progression se
            calcule à partir de ton 1RM estimé.
          </p>
          <button type="button" className={styles.plein} onClick={() => setFormulaireOuvert(true)}>
            Créer mon premier objectif
          </button>
        </section>
      )}

      <div className={styles.mats}>
        {principal && (
          <motion.section
            className={styles.principal}
            key={principal.id}
            aria-label="Objectif principal"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.9, ease: EXPO }}
          >
            <div className={styles.drisse}>
              <Drisse objectif={principal} grande rang={0} />
            </div>
            <div className={styles.fiche}>
              <p className={styles.geant}>
                <strong>{compteARebours(principal.jours_restants)}</strong>
              </p>
              <p className={styles.manque}>{manque(principal)}</p>
              <h2 className={styles.titre}>{principal.titre}</h2>
              <p className={styles.quand}>
                {principal.type === 'competition' ? 'Compétition' : 'Max'} en{' '}
                {principal.exercice.toLowerCase()}, {dateLongue(principal.date_cible)}.
              </p>
              <Explications objectif={principal} className={styles.explications}>
                <div>
                  <dt>Cible</dt>
                  <dd>
                    {principal.charge_externe
                      ? `${nombre(principal.valeur_cible_kg)} kg à la barre`
                      : `+${nombre(principal.valeur_cible_kg)} kg de lest`}
                  </dd>
                </div>
                <div>
                  <dt>1RM estimé</dt>
                  <dd>
                    {principal.progression
                      ? `${chargeSansUnite(principal.progression.e1rm_lest_kg, principal.charge_externe)} kg (le ${dateCourte(principal.progression.le)})`
                      : 'pas encore estimé : il faut une pesée et une série avec RPE'}
                  </dd>
                </div>
              </Explications>
              <div className={styles.blocs}>
                <span className={styles.quand}>Programme</span>
                {principal.blocs.length ? (
                  principal.blocs.map((b) => (
                    <Link key={b.id} to="/objectifs/blocs" className={styles.puce}>
                      {b.nom}
                    </Link>
                  ))
                ) : (
                  <Link to={`/objectifs/blocs?objectif=${principal.id}`} className={styles.lien}>
                    Rattacher un bloc →
                  </Link>
                )}
              </div>
              <div className={styles.actions}>
                <button
                  type="button"
                  className={styles.bouton}
                  onClick={() => void changerStatut(principal, 'atteint')}
                >
                  Marquer atteint
                </button>
                <button
                  type="button"
                  className={styles.discret}
                  onClick={() => void changerStatut(principal, 'abandonne')}
                >
                  Abandonner
                </button>
              </div>
            </div>
          </motion.section>
        )}

        {autres.length > 0 && (
          <section className={styles.autres} aria-label="Autres objectifs">
            {autres.map((o, i) => (
              <motion.article
                key={o.id}
                className={styles.autre}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.8, delay: 0.3 + i * 0.1, ease: EXPO }}
              >
                <Drisse objectif={o} rang={i + 1} />
                <h3>{o.titre}</h3>
                <p className={styles.chiffres}>
                  {o.progression ? chargeSansUnite(o.progression.e1rm_lest_kg, o.charge_externe) : '—'} /{' '}
                  {nombre(o.valeur_cible_kg)} kg · {o.exercice}
                </p>
                <CibleRevueCourte objectif={o} />
                <div className={styles.actionsAutre}>
                  {o.statut === 'en_cours' ? (
                    <button type="button" className={styles.bouton} onClick={() => void mettreEnAvant(o)}>
                      Mettre en avant
                    </button>
                  ) : (
                    <button
                      type="button"
                      className={styles.bouton}
                      onClick={() => void changerStatut(o, 'en_cours')}
                    >
                      Reprendre
                    </button>
                  )}
                  <SupprimerSur
                    quoi="Cet objectif"
                    className={styles.discret}
                    supprimer={() => supprimer(o)}
                  />
                </div>
              </motion.article>
            ))}
          </section>
        )}
      </div>
    </div>
  )
}
