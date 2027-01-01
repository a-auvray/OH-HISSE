import { Pochoir } from '../../pieces/Pochoir'
import { ciblesDe, compteDe, ecrire, type Etat, type Exo, seriePeinte, uneDePlus } from './ecriture'
import { largeurDesSeries } from './miseEnPage'
import { rangDe, signer, TEINTES } from './mots'
import styles from './Saisie.module.css'
import type { Ecriture } from './useEcriture'
import { estTenue, type LigneSerie, porteUnMenton } from '../../../../espaces/streetlifting/formulaire'
import { PRISES, aUnePrise } from '../../../../espaces/streetlifting/modules'

const virgule = (t: string) => ecrire(Number(t.replace(',', '.')))

/** Ce qu'on écrit sous une série : ce qui la distingue, sinon son effort. */
function sous(etat: Etat, exo: Exo, s: LigneSerie, tete: string): { texte: string; dit: boolean } {
  if (s.echec) return { texte: 'échec', dit: true }
  if (s.lest !== '' && exo.module !== 'poids_de_corps' && (s.typeSerie !== 'travail' || s.lest !== tete))
    return { texte: `${signer(virgule(s.lest), exo.exercice)} kg`, dit: seriePeinte(etat, exo, s) }
  if (s.typeSerie !== 'travail')
    return {
      texte: s.typeSerie === 'backoff' ? 'légère' : exo.module === 'test' ? 'montée' : 'échauffement',
      dit: false,
    }
  if (s.rpe) return { texte: `effort ${virgule(s.rpe)}`, dit: true }
  const vise = etat.vises[s.cle]
  return { texte: vise ? `effort ${virgule(vise)}` : 'effort ?', dit: false }
}

const prisesDe = (s: LigneSerie) =>
  s.prises
    ? s.prises.map((p) => PRISES.find((x) => x.valeur === p)?.court ?? '?').join(' ')
    : (PRISES.find((x) => x.valeur === s.prise)?.nom.toLowerCase() ?? '')

/** Au-delà de quatre séries, le mot entier déborderait sur la voisine : « pron. », « supi. ». */
const abreger = (mot: string) => (mot.length > 10 ? mot : mot.length > 7 ? `${mot.slice(0, 4)}.` : mot)

/** Les séries une à une : on touche celle qui a été différente, et la phrase ne parle plus que d'elle. */
export function Series({ exo, ecriture }: { exo: Exo; ecriture: Ecriture }) {
  const groupe = exo.groupe
  if (!groupe) return null
  const { etat, ou } = ecriture
  const n = groupe.series.length
  const tete = ciblesDe(groupe, null)[0]?.lest ?? ''
  const avecPrise = aUnePrise(exo.exercice.slug) && groupe.series.some((s) => s.prise ?? s.prises)
  return (
    <div
      className={styles.series}
      role="group"
      aria-label="Séries, une à une"
      data-dense={n > 12 ? 'fort' : n > 6 ? '' : undefined}
      style={{ width: `calc(${n > 6 ? 704 : largeurDesSeries(n)} * var(--u))` }}
    >
      {groupe.series.map((s) => {
        const peinte = seriePeinte(etat, exo, s)
        const la = ou?.serie === s.cle
        const { texte, dit } = sous(etat, exo, s, tete)
        const prise = avecPrise ? prisesDe(s) : ''
        const tenue = estTenue(groupe, s)
        const compte = compteDe(groupe, s)
        const menton = s.menton && porteUnMenton(groupe, s) ? `menton ${s.menton}` : ''
        return (
          <button
            key={s.cle}
            type="button"
            className={styles.serie}
            aria-pressed={la}
            aria-label={`${rangDe(groupe, s.cle)} : ${compte || '?'} ${tenue ? 'secondes' : 'répétitions'}, ${texte}${prise && `, ${prise}`}${menton && `, ${menton}`}${peinte ? '' : ', proposée'}`}
            onClick={(e) => {
              if (!ou) return
              const champ = (e.target as HTMLElement).closest('small') ? 'effort' : tenue ? 'duree' : 'reps'
              if (la) ecriture.viser({ ...ou, serie: null })
              else ecriture.viser({ ...ou, serie: s.cle, champ, entree: champ })
            }}
          >
            <Pochoir
              texte={compte ? `${compte}${tenue ? 's' : ''}` : '?'}
              peint={peinte}
              couleur={TEINTES[exo.module]}
              contour="var(--blanc-voile)"
              muet
            />
            <small data-dit={dit || undefined}>{texte}</small>
            {prise && n <= 6 && <small data-dit>{n > 4 ? abreger(prise) : prise}</small>}
            {menton && n <= 6 && <small data-dit>{n > 4 ? s.menton : menton}</small>}
          </button>
        )
      })}
      <button
        type="button"
        className={styles.plus}
        aria-label="Ajouter une série"
        onClick={() => {
          ecriture.appliquer(uneDePlus(etat, exo))
          if (ou) ecriture.viser({ ...ou, serie: null })
        }}
      >
        +
      </button>
    </div>
  )
}
