import type { ReactNode } from 'react'

import { dateCourte } from '../../../../commun/format'
import type { Catalogue } from '../../../../espaces/streetlifting/catalogue'
import { derniereFois, dernierRenfo } from '../../../../espaces/streetlifting/dernieres'
import { estUnTopSet, type LigneSerie } from '../../../../espaces/streetlifting/formulaire'
import { changerSerie } from '../../../../espaces/streetlifting/gestes'
import { aUnePrise } from '../../../../espaces/streetlifting/modules'
import { ecrire, type Exo, modifier, uneDeMoins, unePuisLegeres, unPalier } from './ecriture'
import { autour, direGroupe, DITES, majuscule, pluriel, rangDe, signer } from './mots'
import styles from './Saisie.module.css'
import type { Ecriture } from './useEcriture'

/** À côté de la phrase : ce qui était prévu, la dernière fois, et les gestes rares. */
export function Cote({
  exo,
  ecriture,
  catalogue,
  poidsKg,
}: {
  exo: Exo
  ecriture: Ecriture
  catalogue: Catalogue
  poidsKg: number | null
}) {
  const { etat, ou, avant, appliquer } = ecriture
  if (!ou) return null
  const { groupe } = exo
  const geste = (nom: ReactNode, faire: () => void, enfonce?: boolean) => (
    <button
      type="button"
      className={styles.lien}
      aria-pressed={enfonce}
      onClick={() => (faire(), ecriture.rejoindre())}
    >
      {nom}
    </button>
  )

  if (!groupe) {
    const fois = dernierRenfo(avant, exo.exercice.id)
    return (
      <div className={styles.cote}>
        {fois && (
          <p>
            Le {dateCourte(fois.date)} : <b>{pluriel(fois.series, 'série')}</b>
          </p>
        )}
        <div className={styles.gestes}>{geste('Enlever', () => ecriture.retirer(exo))}</div>
      </div>
    )
  }

  const avecPrise = aUnePrise(exo.exercice.slug)
  const serie = groupe.series.find((s) => s.cle === ou.serie)
  if (serie) {
    const changer = (modif: Partial<LigneSerie>) =>
      appliquer(modifier(etat, exo, (g) => changerSerie(g, serie.cle, modif)))
    const aPart = exo.module === 'test' ? 'montee' : 'backoff'
    return (
      <div className={styles.cote}>
        <p>
          <b>{majuscule(rangDe(groupe, serie.cle))}</b> sur {groupe.series.length}
        </p>
        <div className={styles.gestes}>
          {geste('Échec', () => changer({ echec: !serie.echec }), serie.echec)}
          {exo.module !== 'poids_de_corps' &&
            geste(
              aPart === 'montee' ? 'Échauffement' : 'Légère, hors max',
              () => changer({ typeSerie: serie.typeSerie === aPart ? 'travail' : aPart }),
              serie.typeSerie === aPart,
            )}
          {avecPrise && geste('Prise', () => ecriture.ouvrir('prise'))}
          {groupe.series.length > 1 &&
            geste('Enlever cette série', () => {
              appliquer(uneDeMoins(etat, exo, serie.cle))
              ecriture.viser({ ...ou, serie: null })
            })}
          {geste('Toutes les séries', () => ecriture.viser({ ...ou, serie: null }))}
        </div>
      </div>
    )
  }

  const fois = derniereFois(avant, exo.module, catalogue.categorie, exo.exercice.id)
  const travail = groupe.series.filter((s) => s.typeSerie === 'travail')
  const prevu = travail.find((s) => s.prevu)?.prevu
  const methode = fois?.groupe.methode
  const { montees } = autour(groupe)
  const topSet = estUnTopSet(groupe.series)
  const legereVide = groupe.series.some((s) => s.typeSerie === 'backoff' && s.lest === '')
  return (
    <div className={styles.cote}>
      {prevu && (
        <p>
          Prévu :{' '}
          <b>
            {prevu.lest !== null && `${signer(ecrire(prevu.lest), exo.exercice)} kg, `}
            {travail.length} fois {prevu.reps}
            {prevu.rpe ? `, effort ${ecrire(prevu.rpe)}` : ''}
          </b>
        </p>
      )}
      {fois && (
        <p>
          Le {dateCourte(fois.date)} : <b>{direGroupe(fois.groupe, exo.exercice, exo.module)}</b>
        </p>
      )}
      {groupe.methode && <p>{DITES[groupe.methode].compte} Ne compte pas dans ton max.</p>}
      {topSet && legereVide && !exo.exercice.charge_externe && poidsKg === null && (
        <p>La charge des légères est à dire : ton poids n’est pas connu.</p>
      )}
      <div className={styles.gestes}>
        {avecPrise && geste('Prise', () => ecriture.ouvrir('prise'))}
        {exo.module !== 'test' &&
          methode &&
          methode !== groupe.methode &&
          geste(majuscule(DITES[methode].dite), () =>
            appliquer(modifier(etat, exo, (g) => ({ ...g, methode }))),
          )}
        {exo.module !== 'test' && geste('Méthode', () => ecriture.ouvrir('methode'))}
        {exo.module === 'force' &&
          !topSet &&
          geste('1 lourde, 3 légères', () => appliquer(unePuisLegeres(etat, exo, poidsKg)))}
        {exo.module === 'test' &&
          geste('Ajouter une montée', () => {
            const palier = unPalier(etat, exo)
            appliquer(palier.etat)
            ecriture.viser({ ...ou, champ: 'lest', serie: palier.serie, entree: 'lest' })
          })}
        {montees > 0 &&
          geste('Sans montée', () =>
            appliquer(
              modifier(etat, exo, (g) => ({
                ...g,
                series: g.series.filter((s) => s.typeSerie !== 'montee'),
              })),
            ),
          )}
        {geste('Enlever', () => ecriture.retirer(exo))}
      </div>
    </div>
  )
}
