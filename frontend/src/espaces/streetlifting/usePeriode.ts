import { type FormEvent, useState } from 'react'

import { api } from '../../api/client'
import { messageErreur, type PeriodeColoree } from '../../api/types'
import { type Couleur, datesDe } from './periodes'

/** Sans `id` : une période à créer. */
export type Brouillon = Pick<PeriodeColoree, 'debut' | 'fin'> & Partial<PeriodeColoree>

/** Nommer, dater, colorer ou effacer une période. Aucune séance n'en dépend. */
export function usePeriode(
  brouillon: Brouillon /** Dit ce qui vient d'être fait, et si la période n'est plus. */,
  fait: (phrase: string, effacee: boolean) => void,
) {
  const { id } = brouillon
  const [libelle, setLibelle] = useState(brouillon.libelle ?? '')
  const [debut, setDebut] = useState(brouillon.debut)
  const [fin, setFin] = useState(brouillon.fin)
  const [couleur, setCouleur] = useState<Couleur>(brouillon.couleur ?? 'turquoise')
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [aConfirmer, setAConfirmer] = useState(false)

  async function demander(
    appel: () => Promise<{ error?: unknown; response: Response }>,
    phrase: string,
    effacee = false,
  ) {
    setEnCours(true)
    setErreur(null)
    try {
      const { error, response } = await appel()
      if (response.ok) return fait(phrase, effacee)
      setErreur(messageErreur(error))
    } catch {
      setErreur('Impossible de joindre l’application : rien n’a changé.')
    }
    setEnCours(false)
  }

  function enregistrer(e: FormEvent) {
    e.preventDefault()
    const body = { debut, fin, libelle: libelle.trim(), couleur }
    void demander(
      () =>
        id === undefined
          ? api.POST('/api/streetlifting/periodes', { body })
          : api.PUT('/api/streetlifting/periodes/{periode_id}', {
              params: { path: { periode_id: id } },
              body,
            }),
      `« ${body.libelle} » est ${id === undefined ? 'coloriée' : 'modifiée'} : ${datesDe(body)}`,
    )
  }

  /** La première demande fait seulement demander confirmation. */
  function supprimer() {
    if (id === undefined) return
    if (!aConfirmer) return setAConfirmer(true)
    void demander(
      () => api.DELETE('/api/streetlifting/periodes/{periode_id}', { params: { path: { periode_id: id } } }),
      `« ${brouillon.libelle} » est effacée du calendrier`,
      true,
    )
  }

  return {
    neuve: id === undefined,
    titre: id === undefined ? 'Nouvelle période' : 'Modifier la période',
    libelle,
    setLibelle,
    debut,
    setDebut,
    fin,
    setFin,
    couleur,
    setCouleur,
    /** « 12 déc. au 20 déc. · 9 jours » */
    quand: fin >= debut ? datesDe({ debut, fin }) : 'Dates à revoir',
    incomplete: !libelle.trim() || !debut || !fin || fin < debut,
    enCours,
    erreur,
    aConfirmer,
    enregistrer,
    supprimer,
  }
}
