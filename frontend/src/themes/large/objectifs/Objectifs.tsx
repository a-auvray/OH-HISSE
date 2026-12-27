import { type ReactNode, useState } from 'react'

import { api } from '../../../api/client'
import { type Exercice, messageErreur, type ObjectifLu } from '../../../api/types'
import { charge, dateLongue, nombre } from '../../../commun/format'
import { exiger, useDonnees } from '../../../commun/useDonnees'
import { CibleRevueCourte } from '../../../espaces/objectifs/CibleRevue'
import { DepartObjectif } from '../../../espaces/objectifs/DepartObjectif'
import { FormulaireObjectif, type ObjectifEnCours } from '../../../espaces/objectifs/EspaceObjectifs'
import { STATUTS, useObjectifs } from '../../../espaces/objectifs/useObjectifs'
import { Compteur } from '../pieces/Compteur'
import { Drisse } from './Drisse'
import { niveauActuel, reperes } from './geometrie'
import styles from './Objectifs.module.css'
import { Sonde } from './Sonde'
import { useEcran } from './useEcran'

/** Le temps qui reste, en grand : « J−9 », « Jour J », « J+3 ». */
function compteARebours(jours: number): string {
  return jours === 0 ? 'Jour J' : jours > 0 ? `J−${jours}` : `J+${-jours}`
}

/** Plus le mot est long, plus il est petit : il garde sa place à gauche de la corde. */
const longueur = (mot: string) => (mot.length < 5 ? undefined : mot.length < 7 ? 'moyen' : 'long')

/**
 * Les objectifs du Large : on a plongé. Une corde descend jusqu'à une lampe, l'objectif, avec une plaque à
 * la profondeur de chaque chiffre qu'on connaît. Un objectif à la fois occupe l'écran ; les autres sont en
 * haut, à un clic. Atteint, la lampe remonte et la surface s'éclaire.
 */
export function ObjectifsLarge() {
  const { objectifs, exercices, liste, principal, recharger, changerStatut, mettreEnAvant, supprimer } =
    useObjectifs()
  const [blocs] = useDonnees(
    async () => exiger(await api.GET('/api/streetlifting/blocs'), (e) => messageErreur(e)),
    [],
  )
  const [choisi, setChoisi] = useState<number | null>(null)
  const [formulaire, setFormulaire] = useState(false)
  const [brouillon, setBrouillon] = useState<ObjectifEnCours | null>(null)
  /** L'objectif qu'on vient de marquer atteint : sa lampe remonte. */
  const [fete, setFete] = useState<number | null>(null)
  const ecran = useEcran()

  const objectif = liste.find((o) => o.id === choisi) ?? principal ?? null
  const ecrire = formulaire && exercices.etat === 'pret'
  const fermer = () => {
    setFormulaire(false)
    setBrouillon(null)
  }

  return (
    <div className={styles.page}>
      <div className={styles.barre}>
        {(liste.length > 1 || (liste.length === 1 && !principal)) && (
          <nav
            className={styles.caps}
            aria-label="Tes objectifs"
            data-nombreux={liste.length > 4 || undefined}
          >
            {liste.map((o) => (
              <button
                key={o.id}
                type="button"
                aria-pressed={!ecrire && o === objectif}
                data-statut={o.statut}
                title={o.titre}
                onClick={() => {
                  fermer()
                  setFete(null)
                  setChoisi(o.id)
                }}
              >
                <i aria-hidden="true" />
                <span>{o.titre}</span>
                <small>
                  {o.statut === 'en_cours' ? compteARebours(o.jours_restants) : STATUTS[o.statut]}
                </small>
              </button>
            ))}
          </nav>
        )}
        <button
          type="button"
          className={styles.bouton}
          onClick={() => (formulaire ? fermer() : setFormulaire(true))}
        >
          {formulaire ? 'Fermer' : '+ Nouvel objectif'}
        </button>
      </div>

      {objectifs.etat === 'erreur' && (
        <p className={styles.erreur} role="alert">
          {objectifs.message}
        </p>
      )}

      {ecrire ? (
        <Nouveau
          exercices={exercices.valeur}
          premier={liste.length === 0}
          suivre={setBrouillon}
          apresCreation={() => {
            fermer()
            setChoisi(null)
            recharger()
          }}
        >
          <Sonde
            ecran={ecran}
            titre="Nouvel objectif"
            cible={brouillon?.cible ?? null}
            externe={brouillon?.externe ?? false}
            reperes={brouillon?.depart != null ? [{ valeur: brouillon.depart, quoi: 'ton départ' }] : []}
            etat="fond"
            pourcentage={null}
          />
        </Nouveau>
      ) : objectif ? (
        <UnObjectif key={objectif.id} objectif={objectif} principal={objectif === principal}>
          <Sonde
            ecran={ecran}
            titre={objectif.titre}
            cible={objectif.valeur_cible_kg}
            externe={objectif.charge_externe ?? false}
            reperes={objectif.statut === 'en_cours' ? reperes(objectif) : []}
            etat={
              objectif.statut === 'en_cours' ? 'fond' : objectif.statut === 'atteint' ? 'surface' : 'eteinte'
            }
            pourcentage={objectif.progression?.pourcentage ?? 0}
          />
          {fete === objectif.id && objectif.statut === 'atteint' && (
            <i className={styles.eclat} aria-hidden="true" />
          )}
          <Drisse objectif={objectif} blocs={blocs.etat === 'pret' ? blocs.valeur : null} ecran={ecran} />
          <div className={styles.actions}>
            {objectif.statut === 'en_cours' ? (
              <>
                {objectif !== principal && (
                  <button
                    type="button"
                    className={styles.principal}
                    onClick={() => {
                      setChoisi(null)
                      void mettreEnAvant(objectif)
                    }}
                  >
                    Mettre en avant
                  </button>
                )}
                <button
                  type="button"
                  className={objectif === principal ? styles.principal : styles.bouton}
                  onClick={() => {
                    // Il reste à l'écran : on le voit remonter, au lieu de passer au suivant.
                    setChoisi(objectif.id)
                    setFete(objectif.id)
                    void changerStatut(objectif, 'atteint')
                  }}
                >
                  Marquer atteint
                </button>
                <button
                  type="button"
                  className={styles.bouton}
                  onClick={() => void changerStatut(objectif, 'abandonne')}
                >
                  Abandonner
                </button>
              </>
            ) : (
              <button
                type="button"
                className={styles.principal}
                onClick={() => void changerStatut(objectif, 'en_cours')}
              >
                Reprendre
              </button>
            )}
            {objectif !== principal && (
              <button
                type="button"
                className={styles.discret}
                onClick={() => {
                  setChoisi(null)
                  void supprimer(objectif)
                }}
              >
                Supprimer
              </button>
            )}
          </div>
        </UnObjectif>
      ) : (
        objectifs.etat === 'pret' && (
          <section className={styles.vide}>
            <Sonde
              ecran={ecran}
              titre=""
              cible={null}
              externe={false}
              reperes={[]}
              etat="eteinte"
              pourcentage={null}
            />
            <h2>Fixe un cap.</h2>
            <p>
              Un max, une compétition : l’objectif structure les blocs qui y mènent, et sa progression se
              calcule à partir de ton 1RM estimé.
            </p>
            <button type="button" className={styles.principal} onClick={() => setFormulaire(true)}>
              Créer mon premier objectif
            </button>
          </section>
        )
      )}
    </div>
  )
}

function Nouveau({
  exercices,
  premier,
  suivre,
  apresCreation,
  children,
}: {
  exercices: Exercice[]
  premier: boolean
  suivre: (objectif: ObjectifEnCours) => void
  apresCreation: () => void
  children: ReactNode
}) {
  return (
    <section className={styles.nouveau} aria-label="Nouvel objectif">
      {children}
      <h2>Nouvel objectif</h2>
      <FormulaireObjectif
        exercices={exercices}
        premier={premier}
        suivre={suivre}
        apresCreation={apresCreation}
      />
    </section>
  )
}

function UnObjectif({
  objectif: o,
  principal,
  children,
}: {
  objectif: ObjectifLu
  principal: boolean
  children: ReactNode
}) {
  const enCours = o.statut === 'en_cours'
  const geant = enCours ? compteARebours(o.jours_restants) : STATUTS[o.statut]
  const niveau = niveauActuel(o)
  const manque = niveau === null ? null : o.valeur_cible_kg - niveau

  return (
    <section className={styles.objectif} aria-label={principal ? 'Objectif principal' : 'Autre objectif'}>
      <div className={styles.recit}>
        <p className={styles.geant} data-longueur={longueur(geant)} data-statut={o.statut}>
          {geant}
        </p>
        {enCours && (
          <p className={styles.manque}>
            {manque === null ? (
              'Pas encore estimé'
            ) : manque <= 0 || o.progression?.cible_atteinte ? (
              'Cible atteinte'
            ) : (
              <>
                Il te manque{' '}
                <Compteur valeur={manque} ecrire={(v) => `${nombre(Math.round(v * 10) / 10)} kg`} />
              </>
            )}
          </p>
        )}
        <h2 className={styles.titre} title={o.titre}>
          {o.titre}
        </h2>
        <p className={styles.quand}>
          {o.type === 'competition' ? 'Compétition' : 'Max'} en {o.exercice.toLowerCase()},{' '}
          {dateLongue(o.date_cible)}
          {enCours && o.jours_restants < 0 && `. Échéance passée de ${-o.jours_restants} j`}
          {enCours && niveau === null && '. Il faut une pesée et une série avec RPE pour estimer ton max'}.
        </p>
      </div>

      <dl className={styles.faits}>
        {enCours ? (
          <DepartObjectif objectif={o} />
        ) : (
          <div>
            <dt>Dernier max estimé</dt>
            <dd>
              {o.progression ? charge(o.progression.e1rm_lest_kg, o.charge_externe) : 'aucun'}
              <CibleRevueCourte objectif={o} />
            </dd>
          </div>
        )}
        {enCours && o.progression && (
          <div>
            <dt>Chemin fait depuis ton départ</dt>
            <dd>{Math.round(o.progression.pourcentage)} %</dd>
          </div>
        )}
      </dl>
      {children}
    </section>
  )
}
