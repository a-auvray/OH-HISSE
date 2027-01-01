import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react'

import type { SeanceDuJour, SeanceLue } from '../../../../api/types'
import type { Catalogue } from '../../../../espaces/streetlifting/catalogue'
import { dAvant, derniereFois, dernierRenfo } from '../../../../espaces/streetlifting/dernieres'
import {
  depuisSeanceDuJour,
  estCommencee,
  type Formulaire,
  type MODELES,
  type Module,
} from '../../../../espaces/streetlifting/formulaire'
import { changerExercice } from '../../../../espaces/streetlifting/gestes'
import type { EtatSaisie } from '../../../../espaces/streetlifting/useSaisie'
import {
  estCorrigee,
  garder,
  garderCorrection,
  oublier,
  oublierCorrection,
} from '../../../../espaces/streetlifting/brouillon'
import {
  comprendre,
  confirmer,
  cran,
  dejaEcrite,
  enlever,
  entame,
  type Etat,
  type Exo,
  exosDe,
  frappable,
  garderLePeint,
  lire,
  type Manque,
  manqueDe,
  modifier,
  type Nombre,
  nombresDe,
  peindreHissees,
  poser,
  proposer,
  proposerRenfo,
  type Reste,
  resteDe,
  toutPeindre,
  toutTracer,
} from './ecriture'
import { nomCourt } from './mots'

/** Ce qu'on peut choisir dans une liste, sous la phrase. */
export type Liste = 'nom' | 'methode' | 'prise'
export type Champ = Nombre | Liste
export const estNombre = (champ: Champ): champ is Nombre => !['nom', 'methode', 'prise'].includes(champ)

/** Où en est la main : dans quelle phrase, sur quel mot, pour quelle série (aucune : toutes). */
export interface Main {
  exo: string
  champ: Champ
  serie: string | null
  /** Le nombre par lequel on est entré dans une série : on y revient à la suivante. */
  entree: Nombre
}

export type Question = { quoi: 'manque'; manque: Manque } | { quoi: 'reste'; reste: Reste[] } | null

/** Tout ce qui se passe quand on écrit une séance au pochoir. Les règles sont dans `ecriture`. */
export function useEcriture({
  saisie,
  formulaire,
  catalogue,
  seances,
  depart,
  origine,
  page,
}: {
  saisie: EtatSaisie
  formulaire: Formulaire
  catalogue: Catalogue
  seances: readonly SeanceLue[]
  /** Ce qui était tracé à l'ouverture. */
  depart: Pick<Etat, 'traces' | 'vises'>
  /** La séance telle qu'elle est enregistrée, quand on la corrige. */
  origine: Formulaire | null
  /** Où chercher le nombre actif. */
  page: RefObject<HTMLElement | null>
}) {
  const [marques, setMarques] = useState(depart)
  const etat: Etat = { formulaire, ...marques }
  const exos = exosDe(formulaire, catalogue)
  const [main, setMain] = useState<Main | null>(() => {
    const premier = exos[0]
    return premier ? prendre(etat, premier) : null
  })
  const [frappe, setFrappe] = useState<{ texte: string; base: Etat } | null>(null)
  const [question, setQuestion] = useState<Question>(null)
  const [enleve, setEnleve] = useState<{ etat: Etat; nom: string } | null>(null)
  const { poidsKg } = saisie
  const avant = dAvant(seances, formulaire.date, saisie.id ? Number(saisie.id) : undefined)

  const actif = exos.find((e) => e.cle === main?.exo) ?? exos[0] ?? null
  const ou: Main | null = actif && (main?.exo === actif.cle ? main : prendre(etat, actif))
  // Une série enlevée ne se choisit plus.
  const serie = ou?.serie && actif?.groupe?.series.some((s) => s.cle === ou.serie) ? ou.serie : null

  /** Après un geste, le clavier va au nombre actif : on ne le cherche jamais. */
  const aRejoindre = useRef<'nombre' | 'puis' | null>(actif ? 'nombre' : null)
  // Tout de suite, avec l'écran neuf : différé, il pourrait servir à un rendu d'avant et le geste serait perdu.
  useLayoutEffect(() => {
    const quoi = aRejoindre.current
    if (!quoi) return
    aRejoindre.current = null
    const el = page.current?.querySelector<HTMLElement>(quoi === 'puis' ? '[data-valider]' : '[data-ici]')
    el?.focus({ preventScroll: true })
    if (el instanceof HTMLInputElement) el.select()
  })

  // Une séance commencée se retrouve, même après être allé voir une autre page.
  const neuve = !saisie.id && !saisie.bilan
  useEffect(() => {
    if (!neuve) return
    if (estCommencee(formulaire)) garder({ formulaire, ...marques })
    else oublier()
  }, [neuve, formulaire, marques])
  useEffect(() => {
    if (saisie.bilan && !saisie.id) oublier()
  }, [saisie.bilan, saisie.id])
  // Une correction commencée aussi : partir la garde, l'enregistrer ou l'annuler l'oublie.
  const corrigee = !!origine && !saisie.bilan && estCorrigee(formulaire, origine)
  useEffect(() => {
    if (!saisie.id || !origine) return
    if (corrigee) garderCorrection(saisie.id, origine, { formulaire, ...marques })
    else oublierCorrection(saisie.id)
  }, [saisie.id, origine, corrigee, formulaire, marques])

  function appliquer(e: Etat) {
    saisie.setFormulaire(e.formulaire)
    setMarques({ traces: e.traces, vises: e.vises })
    if (question) setQuestion(null)
    if (saisie.problemes.length) saisie.setProblemes([])
  }
  /** Revient à la séance telle qu'elle est enregistrée. */
  function annulerLaCorrection() {
    if (!origine) return
    setFrappe(null)
    setEnleve(null)
    const e = dejaEcrite(origine)
    appliquer(e)
    commencer(e)
  }
  /** Va à un nombre et lui donne le clavier. */
  function viser(ici: Main) {
    setFrappe(null)
    aRejoindre.current = 'nombre'
    setMain(ici)
  }
  /** Rend le clavier au nombre actif, après un geste fait ailleurs. */
  const rejoindre = () => (aRejoindre.current ??= 'nombre')
  const exoDans = (e: Etat, cle: string) => exosDe(e.formulaire, catalogue).find((x) => x.cle === cle)

  // --- Écrire dans le nombre actif ---

  function frapper(texte: string) {
    if (!actif || !ou || !estNombre(ou.champ) || !frappable(ou.champ, texte)) return
    const base = frappe?.base ?? etat
    const exo = exoDans(base, actif.cle) ?? actif
    const valeur = comprendre(ou.champ, texte)
    if (valeur !== null) appliquer(poser(base, exo, ou.champ, valeur, serie, poidsKg))
    else if (texte === '' && ou.champ !== 'series') appliquer(poser(base, exo, ou.champ, '', serie, poidsKg))
    else appliquer(base)
    setFrappe({ texte, base })
  }
  function pousser(sens: 1 | -1) {
    if (!actif || !ou || !estNombre(ou.champ)) return
    setFrappe(null)
    // Le nombre reste choisi en entier : la frappe suivante le remplace.
    rejoindre()
    appliquer(cran(etat, actif, ou.champ, sens, serie, poidsKg))
  }
  /** La réglette : la valeur touchée. */
  function mettre(valeur: number) {
    if (!actif || !ou || !estNombre(ou.champ)) return
    setFrappe(null)
    rejoindre()
    appliquer(poser(etat, actif, ou.champ, String(valeur), serie, poidsKg))
  }

  /** Le nombre d'après (ou d'avant) ; au bout, la série suivante, puis la phrase qui attend. */
  function suivre(sens: 1 | -1, e: Etat = etat) {
    const exo = actif && exoDans(e, actif.cle)
    if (!exo || !ou) return
    const nombres = nombresDe(exo, serie)
    const rang = estNombre(ou.champ) ? nombres.indexOf(ou.champ) + sens : 0
    const voisin = nombres[rang]
    if (voisin) return viser({ ...ou, champ: voisin, serie })
    if (serie && exo.groupe) {
      const series = exo.groupe.series
      const autre = series[series.findIndex((s) => s.cle === serie) + sens]
      if (autre) return viser({ ...ou, champ: sens > 0 ? ou.entree : 'effort', serie: autre.cle })
      if (sens < 0) return viser({ ...ou, serie: null })
    }
    const tous = exosDe(e.formulaire, catalogue)
    const ici = tous.findIndex((x) => x.cle === exo.cle)
    if (sens < 0) {
      const precedent = tous[ici - 1]
      if (precedent)
        viser({
          exo: precedent.cle,
          champ: nombresDe(precedent, null).at(-1)!,
          serie: null,
          entree: 'effort',
        })
      return
    }
    const attend = [...tous.slice(ici + 1), ...tous.slice(0, ici)].find((x) => resteDe(e, [x]).length > 0)
    if (attend) return viser(prendre(e, attend))
    setFrappe(null)
    aRejoindre.current = 'puis'
    setMain({ ...ou, serie: null })
  }

  /** Entrée : ce nombre est bon, on passe au suivant. */
  function garderEtSuivre() {
    if (!actif || !ou || !estNombre(ou.champ)) return
    const tape = frappe && frappe.texte !== '' && comprendre(ou.champ, frappe.texte) !== null
    const e = tape
      ? etat
      : confirmer(frappe && frappe.texte !== '' ? frappe.base : etat, actif, ou.champ, serie)
    appliquer(e)
    suivre(1, e)
  }
  /** Échap : d'abord ce qu'on tapait, puis la série choisie. Jamais la page. */
  function renoncer() {
    if (frappe) {
      appliquer(frappe.base)
      setFrappe(null)
      aRejoindre.current = 'nombre'
    } else if (ou && !estNombre(ou.champ)) refermer()
    else if (ou && serie) viser({ ...ou, serie: null })
  }

  // --- Les listes ---

  const ouvrir = (champ: Liste) => {
    if (!ou) return
    if (ou.champ === champ) return refermer()
    viser({ ...ou, champ })
  }
  function refermer(e: Etat = etat) {
    const exo = actif && exoDans(e, actif.cle)
    if (exo && ou) viser({ ...ou, champ: attendu(e, exo, serie) })
  }

  function choisirExercice(id: number) {
    if (!actif) return
    if (id === actif.exercice.id) return refermer()
    const isolation = catalogue.categorie(id) === 'renfo'
    const sansLui = enlever(etat, [actif.cle])
    if (isolation) {
      const { etat: e, cle } = proposerRenfo(sansLui, id, dernierRenfo(avant, id))
      appliquer(e)
      return viser({ exo: cle, champ: 'series', serie: null, entree: 'series' })
    }
    if (actif.groupe && entame(etat, actif)) {
      // Ce qui est déjà dit reste : on s'était trompé de nom, pas de nombres.
      const e = modifier(etat, actif, (g) => changerExercice(g, id, catalogue.exercice(id)?.slug))
      appliquer(e)
      return refermer(e)
    }
    const { etat: e, cle } = proposer(
      sansLui,
      actif.module,
      id,
      derniereFois(avant, actif.module, catalogue.categorie, id),
    )
    // Il garde sa place dans la séance.
    const rang = formulaire.groupes.findIndex((g) => g.cle === actif.cle)
    const neuf = e.formulaire.groupes.at(-1)!
    const groupes = e.formulaire.groupes.slice(0, -1)
    if (rang >= 0) groupes.splice(rang, 0, neuf)
    else groupes.push(neuf)
    const range = { ...e, formulaire: { ...e.formulaire, groupes } }
    appliquer(range)
    viser(prendre(range, exoDans(range, cle)!))
  }

  // --- La séance ---

  /** L'exercice qu'un module propose d'abord : celui de la dernière fois, sinon le premier. */
  const premierDe = (module: Module): number | undefined => {
    const pris = new Set(exos.filter((e) => e.module === module).map((e) => e.exercice.id))
    const libre = (id: number | undefined) => id !== undefined && !pris.has(id)
    const recents = avant.flatMap((s) => derniereFois([s], module, catalogue.categorie)?.exercice_id ?? [])
    return (
      recents.find(libre) ??
      catalogue.choix[module].find((x) => libre(x.id))?.id ??
      catalogue.choix[module][0]?.id
    )
  }
  function ajouter(module: Module) {
    const id = premierDe(module)
    if (id === undefined) return
    const { etat: e, cle } = proposer(etat, module, id, derniereFois(avant, module, catalogue.categorie, id))
    appliquer(e)
    viser(prendre(e, exoDans(e, cle)!))
  }
  function poserModele(modele: (typeof MODELES)[number]) {
    const e = modele.lignes.reduce<Etat>(
      (suite, l) => {
        const exercice = catalogue.liste.find((x) => x.slug === l.slug)
        if (!exercice) return suite
        const derniere = derniereFois(avant, l.module, catalogue.categorie, exercice.id)
        return proposer(suite, l.module, exercice.id, derniere, l).etat
      },
      { ...etat, formulaire: { ...formulaire, nom: formulaire.nom || modele.nom } },
    )
    appliquer(e)
    commencer(e)
  }
  function poserSeanceDuJour(seance: SeanceDuJour, hissees: ReadonlySet<string>) {
    const { date, ressenti, note, nom } = formulaire
    const prevue = depuisSeanceDuJour(seance)
    const f = { ...prevue, date, ressenti, note, nom: nom || prevue.nom }
    const e = peindreHissees(toutTracer(f), seance, hissees)
    appliquer(e)
    commencer(e)
  }
  function commencer(e: Etat) {
    const premier = exosDe(e.formulaire, catalogue)[0]
    if (premier) viser(prendre(e, premier))
  }
  function retirer(exo: Exo) {
    setEnleve({ etat, nom: nomCourt(exo.exercice) })
    const e = enlever(etat, [exo.cle])
    appliquer(e)
    const rang = exos.findIndex((x) => x.cle === exo.cle)
    const voisin = exos[rang + 1] ?? exos[rang - 1]
    if (voisin) viser(prendre(e, voisin))
    else {
      setFrappe(null)
      aRejoindre.current = 'puis'
    }
  }
  function remettre() {
    if (!enleve) return
    appliquer(enleve.etat)
    setEnleve(null)
    aRejoindre.current = 'nombre'
  }

  /** Valider : s'il manque un nombre on y va ; s'il reste du tracé on demande ; sinon c'est écrit. */
  async function valider(e: Etat = etat, sure = false) {
    if (saisie.enCours) return
    setFrappe(null)
    setEnleve(null)
    const tous = exosDe(e.formulaire, catalogue)
    const manque = manqueDe(e, tous)
    if (manque) {
      viser({ exo: manque.exo.cle, champ: manque.nombre, serie: manque.serie, entree: 'lest' })
      setQuestion({ quoi: 'manque', manque })
      return
    }
    const reste = sure ? [] : resteDe(e, tous)
    if (reste.length) {
      setQuestion({ quoi: 'reste', reste })
      return
    }
    setQuestion(null)
    await saisie.enregistrer(e.formulaire)
  }
  /** Le chrono s'arrête : ses secondes sont faites. L'effort est la question d'après. */
  function chronometrer(cle: string, secondes: number) {
    // L'exercice qui a lancé le chrono, pas forcément celui qu'on regarde maintenant.
    const exo = exos.find((x) => x.groupe?.series.some((s) => s.cle === cle))
    if (!exo?.groupe) return
    setFrappe(null)
    appliquer(poser(etat, exo, 'duree', String(secondes), cle, poidsKg))
    const seule = exo.groupe.series.length === 1
    viser({ exo: exo.cle, champ: 'effort', entree: 'effort', serie: seule ? null : cle })
  }

  /** « Oui » : tout ce qui est tracé est fait. */
  const toutEstFait = () => {
    const e = toutPeindre(etat)
    appliquer(e)
    void valider(e, true)
  }
  /** « Non » : on n'écrit que ce qui est peint. */
  const seulementLePeint = () => {
    if (question?.quoi !== 'reste') return
    const e = garderLePeint(etat, question.reste)
    appliquer(e)
    if (e.formulaire.groupes.length || e.formulaire.renfo.length) void valider(e)
  }

  return {
    etat,
    exos,
    actif,
    ou: ou && { ...ou, serie },
    frappe: frappe?.texte ?? null,
    question,
    enleve: enleve?.nom ?? null,
    corrigee,
    annulerLaCorrection,
    avant,
    appliquer,
    viser,
    rejoindre,
    frapper,
    finirFrappe: () => setFrappe(null),
    pousser,
    mettre,
    suivre,
    garderEtSuivre,
    renoncer,
    ouvrir,
    refermer,
    choisirExercice,
    ajouter,
    poserModele,
    poserSeanceDuJour,
    retirer,
    remettre,
    chronometrer,
    valider,
    toutEstFait,
    seulementLePeint,
  }
}

export type Ecriture = ReturnType<typeof useEcriture>

/** Le premier nombre qui attend quelque chose, sinon le premier. */
function attendu(etat: Etat, exo: Exo, serie: string | null): Nombre {
  const nombres = nombresDe(exo, serie)
  return nombres.find((n) => !lire(etat, exo, n, serie).peint) ?? nombres[0] ?? 'series'
}
export const prendre = (etat: Etat, exo: Exo): Main => ({
  exo: exo.cle,
  champ: attendu(etat, exo, null),
  serie: null,
  entree: 'effort',
})
