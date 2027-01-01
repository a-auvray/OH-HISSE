import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'

import { api } from '../../api/client'
import {
  type Exercice,
  messageErreur,
  type SeanceDuJour,
  type SeanceLue,
  type SeancePrevue,
} from '../../api/types'
import { exiger, useDonnees } from '../../commun/useDonnees'
import { catalogueDe } from './catalogue'
import {
  depuisPrevue,
  depuisSeance,
  depuisSeanceDuJour,
  type Formulaire,
  formulaireVierge,
  type Groupe,
  groupeNeuf,
  type LigneRenfo,
  type MODELES,
  type Module,
  moduleDe,
  nouvelleCle,
  versEcriture,
} from './formulaire'

/** Ce qu'une autre page confie à la saisie : la séance du jour, ou une séance prévue choisie au calendrier. */
export type ArriveeSaisie = { seanceDuJour?: SeanceDuJour; prevue?: SeancePrevue } | null

export interface OptionsSaisie {
  /** Ce qu'une séance neuve reprend à l'ouverture (un brouillon), à la place de ce que l'arrivée propose. */
  reprendre?: () => Formulaire | null
  /** Le poids du corps est celui de la date de la séance, comme quand le serveur compte ses kilos. */
  poidsALaDate?: boolean
}

const HORS_LIGNE = 'Impossible de joindre l’application. Rien n’est perdu : réessaie.'

async function chargerExercices(): Promise<Exercice[]> {
  return exiger(await api.GET('/api/streetlifting/exercices'), (e) => messageErreur(e))
}

export const ligneRenfo = (exerciceId: number, series = 3): LigneRenfo => ({
  cle: nouvelleCle(),
  exercice_id: exerciceId,
  series,
})

/**
 * La saisie d'une séance, sans affichage : ce qu'on charge, ce qu'on modifie, ce qu'on enregistre. La même pour la
 * page commune et pour celle du Large, pour une séance neuve, prévue, ou déjà enregistrée (route avec identifiant).
 */
export function useSaisie({ reprendre, poidsALaDate = false }: OptionsSaisie = {}) {
  const { id } = useParams()
  const arrivee = useLocation().state as ArriveeSaisie
  const naviguer = useNavigate()
  const [exercices] = useDonnees(chargerExercices, [])
  const [formulaire, setFormulaire] = useState<Formulaire | null>(() => {
    if (id) return null
    const repris = reprendre?.()
    if (repris) return repris
    if (arrivee?.prevue) return depuisPrevue(arrivee.prevue)
    return arrivee?.seanceDuJour ? depuisSeanceDuJour(arrivee.seanceDuJour) : formulaireVierge()
  })
  const jour = poidsALaDate ? formulaire?.date || undefined : undefined
  // Sans pesée, le serveur répond 404 : la saisie marche quand même, sans calcul des back-off au lest.
  const [pesee, repeser] = useDonnees(
    async () =>
      (await api.GET('/api/vie-courante/poids', jour ? { params: { query: { jour } } } : {})).data ?? null,
    [jour],
  )
  // La séance du programme que l'appli a reconnue dans celle qu'on modifie.
  const [reconnue, setReconnue] = useState<SeanceLue['programme']>(null)
  const [problemes, setProblemes] = useState<string[]>([])
  const [enCours, setEnCours] = useState(false)
  const [bilan, setBilan] = useState<SeanceLue | null>(null)

  // Modification : on charge la séance enregistrée.
  useEffect(() => {
    if (!id) return
    let actif = true
    api
      .GET('/api/streetlifting/seances/{seance_id}', { params: { path: { seance_id: Number(id) } } })
      .then(({ data, error }) => {
        if (!actif) return
        if (data) {
          setFormulaire(depuisSeance(data))
          setReconnue(data.programme ?? null)
        } else setProblemes([messageErreur(error, 'Séance introuvable.')])
      })
      .catch(() => actif && setProblemes(['Séance introuvable.']))
    return () => {
      actif = false
    }
  }, [id])

  const catalogue = exercices.etat === 'pret' ? catalogueDe(exercices.valeur) : null
  const groupesDe = (module: Module): Groupe[] =>
    formulaire?.groupes.filter((g) => moduleDe(g, catalogue?.categorie(g.exercice_id)) === module) ?? []
  /** Les modules où il y a quelque chose. */
  const presents = (catalogue?.disponibles ?? []).filter(
    (m) => groupesDe(m).length > 0 || (m === 'volume' && (formulaire?.renfo.length ?? 0) > 0),
  )

  // --- Mises à jour immuables du formulaire ---
  const changer = (modif: Partial<Formulaire>) => setFormulaire((f) => f && { ...f, ...modif })
  const changerGroupe = (cle: string, modif: (g: Groupe) => Groupe) =>
    setFormulaire((f) => f && { ...f, groupes: f.groupes.map((g) => (g.cle === cle ? modif(g) : g)) })
  const retirerGroupe = (cle: string) =>
    setFormulaire((f) => f && { ...f, groupes: f.groupes.filter((g) => g.cle !== cle) })
  const retirerModule = (module: Module) => {
    const partants = new Set(groupesDe(module).map((g) => g.cle))
    setFormulaire(
      (f) =>
        f && {
          ...f,
          groupes: f.groupes.filter((g) => !partants.has(g.cle)),
          renfo: module === 'volume' ? [] : f.renfo,
        },
    )
  }
  const ajouter = (module: Module) => {
    const premier = catalogue?.choix[module][0]
    if (premier) setFormulaire((f) => f && { ...f, groupes: [...f.groupes, groupeNeuf(module, premier.id)] })
  }
  const changerRenfo = (modif: (renfo: LigneRenfo[]) => LigneRenfo[]) =>
    setFormulaire((f) => f && { ...f, renfo: modif(f.renfo) })
  /** Un exercice devenu une isolation : il quitte les séries détaillées. */
  const enRenfo = (cle: string, exerciceId: number) =>
    setFormulaire(
      (f) =>
        f && {
          ...f,
          groupes: f.groupes.filter((g) => g.cle !== cle),
          renfo: [...f.renfo, ligneRenfo(exerciceId)],
        },
    )
  const poserModele = (modele: (typeof MODELES)[number]) =>
    setFormulaire(
      (f) =>
        f && {
          ...f,
          nom: f.nom || modele.nom,
          groupes: modele.lignes.flatMap((l) => {
            const exercice = catalogue?.liste.find((e) => e.slug === l.slug)
            return exercice ? [groupeNeuf(l.module, exercice.id, l.series, String(l.reps))] : []
          }),
        },
    )

  /** Envoie la séance (celle du formulaire, sauf si on en donne une autre). Vrai si elle est enregistrée. */
  async function enregistrer(aEcrire: Formulaire | null = formulaire): Promise<boolean> {
    if (!aEcrire) return false
    const corps = versEcriture(aEcrire)
    if (Array.isArray(corps)) {
      setProblemes(corps)
      return false
    }
    setEnCours(true)
    try {
      const reponse = id
        ? await api.PUT('/api/streetlifting/seances/{seance_id}', {
            params: { path: { seance_id: Number(id) } },
            body: corps,
          })
        : await api.POST('/api/streetlifting/seances', { body: corps })
      if (reponse.data) {
        setBilan(reponse.data)
        // La séance confiée par l'autre page est écrite : recharger la page ne doit pas la reproposer.
        // Sans passer par le routeur : il rouvrirait la page, et le bilan disparaîtrait.
        if (arrivee) window.history.replaceState({ ...window.history.state, usr: null }, '')
        return true
      }
      setProblemes([messageErreur(reponse.error, 'Enregistrement impossible.')])
    } catch {
      setProblemes([HORS_LIGNE])
    } finally {
      setEnCours(false)
    }
    return false
  }

  async function supprimer() {
    if (!id) return
    try {
      const { response, error } = await api.DELETE('/api/streetlifting/seances/{seance_id}', {
        params: { path: { seance_id: Number(id) } },
      })
      if (response.ok) naviguer('/streetlifting')
      else setProblemes([messageErreur(error, 'Suppression impossible.')])
    } catch {
      setProblemes([HORS_LIGNE])
    }
  }

  return {
    id,
    arrivee,
    exercices,
    catalogue,
    formulaire,
    setFormulaire,
    poidsKg: pesee.etat === 'pret' ? (pesee.valeur?.kg ?? null) : null,
    /** `null` : pas de pesée connue ; absent tant qu'on ne sait pas. */
    pesee: pesee.etat === 'pret' ? pesee.valeur : undefined,
    repeser,
    reconnue,
    problemes,
    setProblemes,
    enCours,
    bilan,
    groupesDe,
    presents,
    changer,
    changerGroupe,
    retirerGroupe,
    retirerModule,
    ajouter,
    changerRenfo,
    enRenfo,
    poserModele,
    enregistrer,
    supprimer,
  }
}

export type EtatSaisie = ReturnType<typeof useSaisie>
