import type { ReactNode } from 'react'

import type { ObjectifLu } from '../../api/types'
import { Depliant } from '../../commun/Depliant'
import { charge } from '../../commun/format'
import { DetailDuCalcul } from './CalculMax'
import { Depart } from './DepartObjectif'
import { departAIndiquer, departDe } from './reste'

/**
 * Ce qui justifie un objectif, sous deux lignes qui en donnent déjà la valeur : la cible que les séances
 * conseillent, et d'où viennent les chiffres (le départ, le chemin fait, le calcul). La page garde l'essentiel.
 */
export function Explications({
  objectif: o,
  className,
  children,
}: {
  objectif: ObjectifLu
  className?: string | undefined
  /** D'autres chiffres, que ce thème ne montre pas déjà ailleurs. */
  children?: ReactNode
}) {
  const { revision, progression } = o
  const kg = (v: number) => charge(v, o.charge_externe)
  const aIndiquer = departAIndiquer(o)
  const chemin = progression && !progression.depart_a_preciser ? Math.round(progression.pourcentage) : null

  return (
    <div className={className}>
      {revision && (
        <Depliant titre={`Cible revue à la ${revision.sens}`} apercu={kg(revision.cible_kg)}>
          <p>
            {revision.raison}. Ta cible de {kg(o.valeur_cible_kg)} est gardée.
          </p>
        </Depliant>
      )}
      {/* Un départ qui manque attend une réponse : le dépli s'ouvre de lui-même. */}
      <Depliant
        titre="Le calcul"
        apercu={
          aIndiquer
            ? 'départ à indiquer'
            : chemin === null
              ? `départ ${kg(departDe(o)!)}`
              : `${chemin} % du chemin`
        }
        ouvert={aIndiquer}
      >
        <dl>
          <div>
            <dt>Départ</dt>
            <dd>
              <Depart objectif={o} />
            </dd>
          </div>
          {children}
          {chemin !== null && (
            <div>
              <dt>Chemin fait depuis</dt>
              <dd>{chemin} %</dd>
            </div>
          )}
        </dl>
        <div className="calcul-max">
          <DetailDuCalcul objectif={o} />
        </div>
      </Depliant>
    </div>
  )
}
