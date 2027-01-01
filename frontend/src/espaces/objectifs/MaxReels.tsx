import { use, useEffect, useState } from 'react'

import { api } from '../../api/client'
import type { components } from '../../api/schema'
import { messageErreur } from '../../api/types'
import { Depliant } from '../../commun/Depliant'
import { charge, chargeSansUnite, dateCourte, dateLongue, nombre } from '../../commun/format'
import { exiger, useDonnees } from '../../commun/useDonnees'
import { ContexteTheme } from '../../themes/contexte'
import { Fonte, FonteTracee } from '../../themes/large/pieces/Fonte'
import { EtiquetteMethode } from '../streetlifting/EtiquetteMethode'
import ui from '../streetlifting/ui.module.css'
import { jamaisVu, maxBattu, retenir } from './maxBattu'
import styles from './MaxReels.module.css'

type MaxReel = components['schemas']['MaxReel']
type ChargeSoulevee = components['schemas']['ChargeSoulevee']

const majuscule = (texte: string) => texte.charAt(0).toUpperCase() + texte.slice(1)
const programme = (c: ChargeSoulevee) => c.bloc ?? 'Hors programme'
const rpe = (c: ChargeSoulevee) => (c.rpe === null ? '' : ` à RPE ${nombre(c.rpe)}`)

/** Les max vraiment faits, sur une répétition. Commun à tous les thèmes ; aucune estimation n'y entre. */
export function MaxReels() {
  const [mouvements] = useDonnees(
    async () => exiger(await api.GET('/api/streetlifting/max-reels'), (e) => messageErreur(e)),
    [],
  )

  return (
    <section className={styles.page} aria-label="Mes max réels">
      <header>
        <h1 className={ui.titre}>Mes max réels</h1>
        <Depliant titre="Ce qui compte comme un max" className={styles.regle}>
          <p>
            Seulement ce que tu as vraiment soulevé, sur une seule répétition. Les max estimés, eux, sont dans
            l’onglet Analyse du Streetlifting.
          </p>
          <p>
            « Série classique » veut dire répétitions enchaînées. Un <strong>cluster</strong> a des petites
            pauses entre les répétitions : à charge égale, c’est plus facile. Il est donc montré à part, avec
            son étiquette, et ne compte ni comme max réel, ni dans le max estimé.
          </p>
        </Depliant>
      </header>

      {mouvements.etat === 'chargement' && <p role="status">Lecture de tes séances…</p>}
      {mouvements.etat === 'erreur' && (
        <p className={ui.erreur} role="alert">
          {mouvements.message}
        </p>
      )}
      {mouvements.etat === 'pret' && mouvements.valeur.length === 0 && (
        <p className={styles.quand}>Aucune séance enregistrée pour l’instant.</p>
      )}
      {mouvements.etat === 'pret' && mouvements.valeur.length > 0 && (
        <div className={styles.liste}>
          {mouvements.valeur.map((m) => (
            <Mouvement key={m.exercice_id} mouvement={m} />
          ))}
        </div>
      )}
    </section>
  )
}

/**
 * Le large : le max, coulé dans son poids de fonte, au bout de la corde. Battu depuis ta dernière visite, il tombe
 * de tout son poids. Sans max, le poids est seulement tracé.
 */
function Poids({ mouvement: m }: { mouvement: MaxReel }) {
  const [neuf] = useState(() => maxBattu(m) !== undefined && jamaisVu(m))
  useEffect(() => retenir(m), [m])
  return (
    <div className={styles.poids} data-neuf={neuf || undefined} aria-hidden="true">
      {m.actuel ? <Fonte chiffre={chargeSansUnite(m.actuel.charge_kg, true)} unite="kg" /> : <FonteTracee />}
    </div>
  )
}

/** Ce qu'on trouvera dessous, dit par son titre : « Ressenti, programme et cluster ». */
function titreDuDetail(m: MaxReel): string {
  const vu = m.actuel ?? m.plus_lourde
  const mots = [
    vu && vu.rpe !== null && 'ressenti',
    vu && 'programme',
    m.actuel && m.plus_lourde && 'série la plus lourde',
    m.plus_lourde_coupee && (m.plus_lourde_coupee.methode ?? 'série coupée').replaceAll('_', '-'),
    m.precedents.length > 0 && 'max précédents',
  ].filter((x) => !!x) as string[]
  const phrase = mots.length < 2 ? (mots[0] ?? '') : `${mots.slice(0, -1).join(', ')} et ${mots.at(-1)}`
  return phrase.charAt(0).toUpperCase() + phrase.slice(1)
}

/** Un mouvement : sa fonte, un seul chiffre et sa date. Tout le reste est sous son dépli. */
function Mouvement({ mouvement: m }: { mouvement: MaxReel }) {
  const large = use(ContexteTheme)?.id === 'large'
  const gain = large ? maxBattu(m) : undefined
  const vu = m.actuel ?? m.plus_lourde
  const detail = titreDuDetail(m)
  return (
    <article className={styles.plaque} data-grave={m.actuel ? 'oui' : 'non'} aria-label={m.exercice}>
      {large && <Poids mouvement={m} />}
      <h2>{m.exercice}</h2>
      {gain !== undefined && (
        <p className={styles.battu}>{gain === null ? 'Ton premier max' : `Battu de ${nombre(gain)} kg`}</p>
      )}
      {vu && (
        <p className={styles.valeur}>
          {charge(vu.charge_kg, m.charge_externe)}
          {!m.actuel && ` × ${vu.reps}`}
        </p>
      )}
      <p className={styles.quand}>
        {m.actuel ? (
          majuscule(dateLongue(m.actuel.date))
        ) : (
          <>Pas encore de max{m.plus_lourde && `. Ton plus lourd, le ${dateCourte(m.plus_lourde.date)}`}</>
        )}
      </p>

      {detail && (
        <Depliant titre={detail} className={styles.detail}>
          {vu && (
            <p>
              {[vu.rpe !== null && `RPE ${nombre(vu.rpe)}`, vu.bloc ?? 'hors programme']
                .filter(Boolean)
                .join(', ')}
              .{!m.actuel && ' En série classique. Aucune répétition unique enregistrée.'}
            </p>
          )}
          {m.actuel && m.plus_lourde && (
            <p>
              Plus lourd, mais en série classique :{' '}
              <strong>
                {charge(m.plus_lourde.charge_kg, m.charge_externe)} × {m.plus_lourde.reps}
              </strong>
              {rpe(m.plus_lourde)}, {dateLongue(m.plus_lourde.date)}. {programme(m.plus_lourde)}.
            </p>
          )}
          {m.plus_lourde_coupee && (
            <p>
              <EtiquetteMethode methode={m.plus_lourde_coupee.methode} />{' '}
              <strong>
                {charge(m.plus_lourde_coupee.charge_kg, m.charge_externe)} × {m.plus_lourde_coupee.reps}
              </strong>
              {rpe(m.plus_lourde_coupee)}, {dateLongue(m.plus_lourde_coupee.date)}.{' '}
              {programme(m.plus_lourde_coupee)}. Plus lourd, mais les répétitions n’ont pas été enchaînées.
            </p>
          )}
          {m.precedents.length > 0 && (
            <table className={styles.precedents}>
              <caption>Max précédents</caption>
              <thead>
                <tr>
                  <th scope="col">Charge</th>
                  <th scope="col">Date</th>
                  <th scope="col">Programme</th>
                </tr>
              </thead>
              <tbody>
                {m.precedents.map((p) => (
                  <tr key={p.seance_id}>
                    <td>{charge(p.charge_kg, m.charge_externe)}</td>
                    <td>{dateLongue(p.date)}</td>
                    <td>{programme(p)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Depliant>
      )}
    </article>
  )
}
