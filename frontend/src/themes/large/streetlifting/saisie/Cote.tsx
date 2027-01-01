import { type ReactNode, useState } from 'react'

import { dateCourte } from '../../../../commun/format'
import type { Catalogue } from '../../../../espaces/streetlifting/catalogue'
import { Chrono } from '../../../../espaces/streetlifting/Chrono'
import { derniereFois, dernierRenfo } from '../../../../espaces/streetlifting/dernieres'
import { consignesEnMots } from '../../../../espaces/streetlifting/execution'
import { estUnTopSet, type LigneSerie, porteUnMenton } from '../../../../espaces/streetlifting/formulaire'
import {
  changerMethode,
  changerSerie,
  changerType,
  noterMenton,
} from '../../../../espaces/streetlifting/gestes'
import { aUnePrise, horsDuMax, MENTONS } from '../../../../espaces/streetlifting/modules'
import { ecrire, type Exo, modifier, serieAuChrono, uneDeMoins, unePuisLegeres, unPalier } from './ecriture'
import { autour, direGroupe, DITES, majuscule, pluriel, rangDe, signer } from './mots'
import styles from './Saisie.module.css'
import type { Ecriture } from './useEcriture'

/** À côté de la phrase : ce qui était prévu, la dernière fois, le chrono d'un maintien, et les gestes rares. */
export function Cote(props: { exo: Exo; ecriture: Ecriture; catalogue: Catalogue; poidsKg: number | null }) {
  const { exo, ecriture } = props
  const tenue = serieAuChrono(ecriture.etat, exo, ecriture.ou?.serie ?? null)
  const visee = tenue && { cle: tenue.cle, nom: rangDe(exo.groupe!, tenue.cle), vise: tenue.prevu?.duree }
  // Une fois lancé, le chrono garde sa série : en ouvrir une autre, ou un autre exercice, ne l'arrête pas.
  const [lancee, setLancee] = useState<typeof visee>(null)
  const mesuree = lancee ?? visee
  return (
    <div className={styles.cote}>
      {mesuree && (
        <Chrono
          nom={mesuree.nom}
          vise={mesuree.vise}
          className={styles.chrono}
          partir={() => setLancee(mesuree)}
          arreter={() => setLancee(null)}
          noter={(s) => ecriture.chronometrer(mesuree.cle, s)}
        />
      )}
      <Gestes {...props} />
    </div>
  )
}

function Gestes({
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
      <>
        {fois && (
          <p>
            Le {dateCourte(fois.date)} : <b>{pluriel(fois.series, 'série')}</b>
          </p>
        )}
        <div className={styles.gestes}>{geste('Enlever', () => ecriture.retirer(exo))}</div>
      </>
    )
  }

  const avecPrise = aUnePrise(exo.exercice.slug)
  const serie = groupe.series.find((s) => s.cle === ou.serie)
  const jugees = avecPrise ? (serie ? [serie] : groupe.series).filter((s) => porteUnMenton(groupe, s)) : []
  const menton = jugees.length > 0 && (
    <div className={styles.gestes} role="group" aria-label="Le menton passe-t-il la barre ?">
      <span aria-hidden="true">Menton{serie || jugees.length < 2 ? '' : ', partout'} :</span>
      {MENTONS.map((m) => (
        <span key={m.valeur}>
          {geste(
            m.nom,
            () => appliquer(modifier(etat, exo, (g) => noterMenton(g, serie?.cle ?? null, m.valeur))),
            jugees.every((s) => s.menton === m.valeur),
          )}
        </span>
      ))}
    </div>
  )
  if (serie) {
    const changer = (modif: Partial<LigneSerie>) =>
      appliquer(modifier(etat, exo, (g) => changerSerie(g, serie.cle, modif)))
    const type = (nom: string, voulu: 'montee' | 'backoff') =>
      geste(
        nom,
        () =>
          appliquer(
            modifier(etat, exo, (g) =>
              changerType(g, serie.cle, serie.typeSerie === voulu ? 'travail' : voulu),
            ),
          ),
        serie.typeSerie === voulu,
      )
    return (
      <>
        <p>
          <b>{majuscule(rangDe(groupe, serie.cle))}</b> sur{' '}
          {groupe.series.filter((s) => s.typeSerie === serie.typeSerie).length}
        </p>
        {menton}
        <div className={styles.gestes}>
          {geste('Échec', () => changer({ echec: !serie.echec }), serie.echec)}
          {type('Échauffement', 'montee')}
          {exo.module !== 'poids_de_corps' && exo.module !== 'test' && type('Légère, hors max', 'backoff')}
          {avecPrise && geste('Prise', () => ecriture.ouvrir('prise'))}
          {groupe.series.length > 1 &&
            geste('Enlever cette série', () => {
              appliquer(uneDeMoins(etat, exo, serie.cle))
              ecriture.viser({ ...ou, serie: null })
            })}
          {geste('Toutes les séries', () => ecriture.viser({ ...ou, serie: null }))}
        </div>
      </>
    )
  }

  const fois = derniereFois(avant, exo.module, catalogue.categorie, exo.exercice.id, groupe.methode)
  const travail = groupe.series.filter((s) => s.typeSerie === 'travail')
  const prevu = travail.find((s) => s.prevu)?.prevu
  const methode = fois?.groupe.methode
  const { montees } = autour(groupe)
  const topSet = estUnTopSet(groupe.series)
  const legereVide = groupe.series.some((s) => s.typeSerie === 'backoff' && s.lest === '')
  const rappels = consignesEnMots({
    prise: travail[0]?.prise ?? null,
    pause_s: groupe.pause ?? null,
    repos_s: groupe.repos ?? null,
  })
  return (
    <>
      {prevu && (
        <p>
          Prévu :{' '}
          <b>
            {prevu.lest !== null && `${signer(ecrire(prevu.lest), exo.exercice)} kg, `}
            {travail.length} fois {prevu.duree ? `${prevu.duree} s` : prevu.reps}
            {prevu.rpe ? `, effort ${ecrire(prevu.rpe)}` : ''}
          </b>
        </p>
      )}
      {rappels.length > 0 && <p>{majuscule(rappels.join(', '))}</p>}
      {fois && (
        <p>
          Le {dateCourte(fois.date)} : <b>{direGroupe(fois.groupe, exo.exercice, exo.module)}</b>
        </p>
      )}
      {groupe.methode && (
        <p>
          {DITES[groupe.methode].compte}
          {horsDuMax(groupe.methode) && ' Ne compte pas dans ton max.'}
        </p>
      )}
      {topSet && legereVide && !exo.exercice.charge_externe && poidsKg === null && (
        <p>La charge des légères est à dire : ton poids n’est pas connu.</p>
      )}
      {menton}
      <div className={styles.gestes}>
        {avecPrise && geste('Prise', () => ecriture.ouvrir('prise'))}
        {exo.module !== 'test' &&
          methode &&
          methode !== groupe.methode &&
          geste(majuscule(DITES[methode].dite), () =>
            appliquer(modifier(etat, exo, (g) => changerMethode(g, methode))),
          )}
        {exo.module !== 'test' && geste('Méthode', () => ecriture.ouvrir('methode'))}
        {exo.module === 'force' &&
          !topSet &&
          geste('1 lourde, 3 légères', () => appliquer(unePuisLegeres(etat, exo, poidsKg)))}
        {geste(exo.module === 'test' ? 'Ajouter une montée' : 'Échauffement', () => {
          const palier = unPalier(etat, exo)
          appliquer(palier.etat)
          const champ = exo.module === 'poids_de_corps' ? 'reps' : 'lest'
          ecriture.viser({ ...ou, champ, serie: palier.serie, entree: champ })
        })}
        {montees > 0 &&
          geste(exo.module === 'test' ? 'Sans montée' : 'Sans échauffement', () =>
            appliquer(
              modifier(etat, exo, (g) => ({
                ...g,
                series: g.series.filter((s) => s.typeSerie !== 'montee'),
              })),
            ),
          )}
        {geste('Enlever', () => ecriture.retirer(exo))}
      </div>
    </>
  )
}
