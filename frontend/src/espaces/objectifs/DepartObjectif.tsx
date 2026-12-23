import { type FormEvent, useState } from 'react'

import { api } from '../../api/client'
import type { ObjectifLu } from '../../api/types'
import { charge } from '../../commun/format'
import { CalculMax } from './CalculMax'
import { CibleRevue } from './CibleRevue'
import { OBJECTIFS_MODIFIES } from './useObjectifs'

/**
 * D'où part la progression : le max que tu as indiqué, sinon la première estimation. Sans lui, un objectif
 * paraîtrait à moitié atteint alors que ce max, tu l'avais déjà. Se corrige sur place, dans tous les thèmes.
 * Avec lui, la cible revue par tes séances, quand il y en a une.
 */
export function DepartObjectif({ objectif }: { objectif: ObjectifLu }) {
  const [edition, setEdition] = useState(false)
  const [valeur, setValeur] = useState('')
  const saisi = objectif.depart_kg != null
  const depart = objectif.depart_kg ?? objectif.progression?.depart_kg ?? null

  async function enregistrer(evenement: FormEvent) {
    evenement.preventDefault()
    const kg = Number(valeur.replace(',', '.'))
    if (valeur.trim() !== '' && !Number.isFinite(kg)) return
    await api.PATCH('/api/objectifs/{objectif_id}/depart', {
      params: { path: { objectif_id: objectif.id } },
      body: { depart_kg: valeur.trim() === '' ? null : kg },
    })
    setEdition(false)
    window.dispatchEvent(new Event(OBJECTIFS_MODIFIES))
  }

  return (
    <>
      <CibleRevue objectif={objectif} />
      <div>
        <dt>Départ</dt>
        <dd>
          {edition ? (
            <form onSubmit={enregistrer} className="depart-objectif">
              <input
                aria-label={`Mon max actuel (${objectif.charge_externe ? 'kg à la barre' : 'kg de lest'})`}
                inputMode="decimal"
                autoFocus
                value={valeur}
                onChange={(e) => setValeur(e.target.value)}
              />
              <button type="submit">OK</button>
            </form>
          ) : (
            <>
              {objectif.progression?.depart_a_preciser
                ? 'à indiquer : l’estimation dépasse déjà ta cible'
                : depart === null
                  ? 'à indiquer'
                  : charge(depart, objectif.charge_externe)}
              {depart !== null && !saisi && !objectif.progression?.depart_a_preciser && ' (estimé)'}{' '}
              <button
                type="button"
                className="lien-depart"
                onClick={() => {
                  setValeur(objectif.depart_kg == null ? '' : String(objectif.depart_kg))
                  setEdition(true)
                }}
              >
                {saisi ? 'modifier' : 'indiquer mon max'}
              </button>
            </>
          )}
          <CalculMax objectif={objectif} />
        </dd>
      </div>
    </>
  )
}
