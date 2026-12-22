import type { ObjectifLu } from '../../api/types'
import { charge } from '../../commun/format'

/** Ce que les dernières séances disent de la cible. Celle que tu as fixée reste affichée, et enregistrée. */
export function CibleRevue({ objectif }: { objectif: ObjectifLu }) {
  const { revision } = objectif
  if (!revision) return null
  return (
    <div data-revision={revision.sens}>
      <dt>Cible revue à la {revision.sens}</dt>
      <dd>
        {charge(revision.cible_kg, objectif.charge_externe)}
        <small className="raison-cible">
          {revision.raison}. Ta cible de {charge(objectif.valeur_cible_kg, objectif.charge_externe)} est
          gardée.
        </small>
      </dd>
    </div>
  )
}

/** La même chose en une ligne, pour les objectifs qui ne sont pas mis en avant. */
export function CibleRevueCourte({ objectif }: { objectif: ObjectifLu }) {
  const { revision } = objectif
  if (!revision) return null
  return (
    <p className="raison-cible">
      Cible revue à {charge(revision.cible_kg, objectif.charge_externe)}. {revision.raison}.
    </p>
  )
}
