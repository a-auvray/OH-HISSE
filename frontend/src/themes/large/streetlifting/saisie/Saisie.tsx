import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'

import { api } from '../../../../api/client'
import type { BlocLu, SeanceDuJour, SeanceLue } from '../../../../api/types'
import { useDonnees } from '../../../../commun/useDonnees'
import type { Catalogue } from '../../../../espaces/streetlifting/catalogue'
import { estCommencee, type Formulaire, type Module } from '../../../../espaces/streetlifting/formulaire'
import { useBlocs } from '../../../../espaces/streetlifting/useProgrammes'
import { type ArriveeSaisie, type EtatSaisie, useSaisie } from '../../../../espaces/streetlifting/useSaisie'
import { Pochoir } from '../../pieces/Pochoir'
import { attendrePolice, policePrete, preparerLesGrains } from '../../pieces/rouleau'
import { seriesDejaHissees } from '../series'
import { Carene, Recap } from './Bas'
import { relire, relireCorrection } from './brouillon'
import { Choix } from './Choix'
import { Cote } from './Cote'
import { dejaEcrite, type Etat, type Exo, lire, peindreHissees, toutTracer } from './ecriture'
import { Ecrit } from './Ecrit'
import { Enleve } from './Enleve'
import { Listes } from './Listes'
import { COLONNE, COLONNES, corpsDeLaPhrase, hautDe, morceauxDe, type Taille, unite } from './miseEnPage'
import { nomDuModule, TEINTES } from './mots'
import { PhraseActive, PhraseAuRepos } from './Phrase'
import { Regle } from './Regle'
import styles from './Saisie.module.css'
import { Scene } from './Scene'
import { Series } from './Series'
import { estNombre, prendre, useEcriture } from './useEcriture'

/** Ce qui est tracé à l'ouverture, selon d'où l'on vient. */
function departDe(
  formulaire: Formulaire,
  id: string | undefined,
  arrivee: ArriveeSaisie,
  repris: Etat | null,
) {
  if (repris) return repris
  if (id) return dejaEcrite(formulaire)
  const etat = toutTracer(formulaire)
  const seance = arrivee?.seanceDuJour
  return seance ? peindreHissees(etat, seance, seriesDejaHissees(seance)) : etat
}

/**
 * Écrire une séance, dans Le large : une phrase au pochoir sur la coque. Tracé, c'est proposé ; peint, c'est fait.
 * Les règles et les appels sont ceux de la page commune (`useSaisie`).
 */
export function SaisieLarge() {
  const { id } = useParams()
  const arrivee = useLocation().state as ArriveeSaisie
  const [repris] = useState(() => {
    if (id) return null
    const { prevue, seanceDuJour: jour } = arrivee ?? {}
    return relire(
      prevue
        ? { bloc_id: prevue.bloc_id, rang_modele: prevue.rang_modele }
        : jour
          ? { bloc_id: jour.bloc?.id ?? null, rang_modele: jour.bloc?.rang_modele ?? null }
          : null,
    )
  })
  const saisie = useSaisie({ reprendre: () => repris?.formulaire ?? null, poidsALaDate: true })
  // La dernière fois sert à proposer : si elle ne vient pas, on écrit quand même.
  const [seances] = useDonnees(async () => (await api.GET('/api/streetlifting/seances')).data ?? [], [])
  const [duJour] = useDonnees(
    async () => (await api.GET('/api/streetlifting/seance-du-jour')).data ?? null,
    [],
  )
  const blocs = useBlocs()

  const { exercices, formulaire, catalogue, problemes } = saisie
  // Une séance enregistrée s'ouvre telle qu'elle est, ou telle qu'on avait commencé à la corriger.
  const [correction, setCorrection] = useState<{ origine: Formulaire; commencee: Etat | null } | null>(null)
  if (id && formulaire && !correction) {
    const commencee = relireCorrection(id, formulaire)
    setCorrection({ origine: formulaire, commencee })
    if (commencee) saisie.setFormulaire(commencee.formulaire)
  }
  const probleme = exercices.etat === 'erreur' ? exercices.message : !formulaire && problemes[0]
  if (probleme)
    return (
      <p className={styles.attente} role="alert">
        {probleme}
        {id && (
          <Link className={`${styles.lien} ${styles.perdue}`} to="/streetlifting/saisie">
            Écrire une séance
          </Link>
        )}
      </p>
    )
  // Tout arrive ensemble : rien ne se pousse sous la main après coup.
  const enRoute = [seances, duJour, blocs].some((d) => d.etat === 'chargement')
  if (!formulaire || !catalogue || enRoute)
    return (
      <p className={styles.attente} role="status">
        Chargement…
      </p>
    )
  return (
    <Page
      saisie={saisie}
      formulaire={formulaire}
      catalogue={catalogue}
      seances={seances.etat === 'pret' ? seances.valeur : []}
      seance={duJour.etat === 'pret' ? duJour.valeur : null}
      blocs={blocs.etat === 'pret' ? blocs.valeur : []}
      depart={() => departDe(formulaire, id, arrivee, correction?.commencee ?? repris)}
      origine={correction?.origine ?? null}
    />
  )
}

/** La place de la scène, et l'unité du thème : elles suivent la fenêtre. */
function useTaille() {
  const [taille, setTaille] = useState<Taille & { u: number }>({ large: 1776, haut: 640, u: 1 })
  const [el, setEl] = useState<HTMLElement | null>(null)
  useEffect(() => {
    if (!el) return
    const mesurer = () => {
      if (el.clientWidth) setTaille({ large: el.clientWidth, haut: el.clientHeight, u: unite() })
    }
    mesurer()
    const observateur = new ResizeObserver(mesurer)
    observateur.observe(el)
    return () => observateur.disconnect()
  }, [el])
  return [taille, setEl] as const
}

/** Les mots se mesurent avec leur vraie police : quand elle arrive, on mesure à nouveau. */
function usePolice() {
  const [, setPrete] = useState(policePrete)
  useEffect(() => {
    let ici = true
    void attendrePolice().then(() => ici && setPrete(true))
    return () => {
      ici = false
    }
  }, [])
}

function Page({
  saisie,
  formulaire,
  catalogue,
  seances,
  seance,
  blocs,
  depart,
  origine,
}: {
  saisie: EtatSaisie
  formulaire: Formulaire
  catalogue: Catalogue
  seances: readonly SeanceLue[]
  seance: SeanceDuJour | null
  blocs: readonly BlocLu[]
  depart: () => Etat
  /** La séance telle qu'elle est enregistrée, quand on la corrige. */
  origine: Formulaire | null
}) {
  const [ouverture] = useState(depart)
  const page = useRef<HTMLFormElement>(null)
  const ecriture = useEcriture({ saisie, formulaire, catalogue, seances, depart: ouverture, origine, page })
  const [{ u, ...taille }, mesurer] = useTaille()
  usePolice()
  const { exos, actif } = ecriture
  // Les peintures dont la page aura besoin, telles que le navigateur les nomme.
  useEffect(() => {
    const el = page.current
    if (!el) return
    const temoin = el.appendChild(document.createElement('i'))
    const couleurs = [...Object.values(TEINTES), 'var(--blanc-voile)'].map((c) => {
      temoin.style.color = c
      return getComputedStyle(temoin).color
    })
    temoin.remove()
    preparerLesGrains(couleurs)
  }, [])
  const { bilan } = saisie
  const { disponibles } = catalogue
  const ecran = bilan ? 'ecrit' : exos.length === 0 ? 'choix' : 'phrase'

  // 1, 2, 3, 4 : un type de séance de plus, sans quitter le clavier. Dans un nombre, un chiffre est un chiffre.
  const ajouter = useRef(ecriture.ajouter)
  useLayoutEffect(() => {
    ajouter.current = ecriture.ajouter
  })
  useEffect(() => {
    if (bilan) return
    const auClavier = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || e.altKey || e.ctrlKey || e.metaKey || !/^[1-9]$/.test(e.key))
        return
      const el = e.target as HTMLElement | null
      // Ailleurs que sur ces mots, un chiffre appartient à ce qu'on vient de toucher.
      if (el && el !== document.body && !el.closest?.('[data-chiffres]')) return
      if (document.querySelector('[role="dialog"], [aria-modal="true"], [data-panneau]')) return
      const module = disponibles[Number(e.key) - 1]
      if (!module) return
      e.preventDefault()
      ajouter.current(module)
    }
    window.addEventListener('keydown', auClavier)
    return () => window.removeEventListener('keydown', auClavier)
  }, [disponibles, bilan])

  const couleur = bilan ? 'var(--blanc-voile)' : TEINTES[exos.at(-1)?.module ?? 'force']
  return (
    <form
      ref={page}
      className={styles.page}
      data-saisie={(!bilan && estCommencee(formulaire)) || undefined}
      data-vide={exos.length === 0 || undefined}
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        void ecriture.valider()
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' || !(e.ctrlKey || e.metaKey) || e.defaultPrevented || bilan) return
        e.preventDefault()
        void ecriture.valider()
      }}
    >
      <h1 className="sr-only">
        {bilan
          ? 'Séance enregistrée'
          : saisie.id
            ? 'Modifier la séance'
            : formulaire.nom || 'Nouvelle séance'}
      </h1>
      <div className={styles.place} ref={mesurer}>
        <Scene ecran={ecran} couleur={couleur}>
          {bilan ? (
            <Ecrit
              key="ecrit"
              seance={bilan}
              catalogue={catalogue}
              poidsKg={saisie.poidsKg}
              taille={taille}
              u={u}
            />
          ) : !actif ? (
            <Choix
              key="choix"
              ecriture={ecriture}
              catalogue={catalogue}
              blocs={blocs}
              seance={seance}
              taille={taille}
              u={u}
            />
          ) : (
            <Phrases
              key="phrase"
              actif={actif}
              ecriture={ecriture}
              catalogue={catalogue}
              poidsKg={saisie.poidsKg}
              taille={taille}
              u={u}
            />
          )}
        </Scene>
      </div>
      <div className={styles.bas} data-parti={!!bilan || undefined} inert={!!bilan}>
        <Recap saisie={saisie} formulaire={formulaire} blocs={blocs} />
        {!bilan && <Carene saisie={saisie} ecriture={ecriture} />}
      </div>
    </form>
  )
}

/** La séance, phrase après phrase : celle qu'on écrit est grande, les autres attendent. */
function Phrases({
  actif,
  ecriture,
  catalogue,
  poidsKg,
  taille,
  u,
}: {
  actif: Exo
  ecriture: ReturnType<typeof useEcriture>
  catalogue: Catalogue
  poidsKg: number | null
  taille: Taille
  u: number
}) {
  const { etat, exos, ou } = ecriture
  const rang = exos.indexOf(actif)
  const avant = exos.slice(0, rang)
  const apres = exos.slice(rang + 1)
  const serie = ou?.serie ?? null
  const lignes = morceauxDe(etat, actif, true, serie)
  const corpsPour = (place?: number) =>
    corpsDeLaPhrase(taille, u, lignes, actif, avant.length, apres.length, place)
  const libre = corpsPour()
  const [colonne, droite] = useColonne(libre.grand * lignes.reduce((h, l) => h + hautDe(l), 0), u)
  // À l'étroit, les repères et les séries prennent toute la hauteur, à droite : le reste s'arrête avant.
  const place = colonne ? taille.large - COLONNE * u : taille.large
  const { grand, petit } = colonne ? corpsPour(place) : libre
  const deux = exos.length > COLONNES
  const auRepos = (liste: Exo[]) =>
    liste.length > 0 && (
      <div className={styles.lignes} data-deux={deux || undefined} style={{ maxWidth: place }}>
        {liste.map((exo) => (
          <PhraseAuRepos
            key={exo.cle}
            etat={etat}
            exo={exo}
            corps={petit}
            large={deux ? place / 2 - 30 * u : place}
            reprendre={(champ) =>
              ecriture.viser({ ...prendre(etat, exo), ...(champ && { champ, entree: champ }) })
            }
          />
        ))}
      </div>
    )
  const nombre = ou && estNombre(ou.champ) ? ou.champ : null
  const lu = nombre && lire(etat, actif, nombre, serie)
  const [neuf, setNeuf] = useState({ cle: '', aDire: false })
  const cle = `${actif.cle}-${nombre}-${serie ?? ''}`
  if (nombre && neuf.cle !== cle) setNeuf({ cle, aDire: !lu?.peint })
  return (
    <div className={styles.phrases} data-liste={!nombre || undefined}>
      {auRepos(avant)}
      <div className={styles.active} style={{ paddingRight: taille.large - place || undefined }}>
        <PhraseActive
          key={actif.cle}
          exo={actif}
          ecriture={ecriture}
          corps={grand}
          valider={() => void ecriture.valider()}
        />
        <div className={styles.droite} ref={droite}>
          <Cote exo={actif} ecriture={ecriture} catalogue={catalogue} poidsKg={poidsKg} />
          <Series exo={actif} ecriture={ecriture} />
        </div>
        {nombre ? (
          <Regle
            key={cle}
            nombre={nombre}
            valeur={lu?.valeur ?? null}
            u={u}
            large={place}
            mettre={ecriture.mettre}
            suivre={neuf.cle === cle && neuf.aDire ? () => ecriture.suivre(1) : null}
          />
        ) : (
          <Listes key={ou?.champ} exo={actif} ecriture={ecriture} catalogue={catalogue} />
        )}
      </div>
      {auRepos(apres)}
      <Puis ecriture={ecriture} modules={catalogue.disponibles} />
    </div>
  )
}

/**
 * Les repères et les séries tiennent-ils à droite de la phrase ? Sinon ils forment une colonne, qui déborde vers
 * le haut ou le bas sans sortir de la page. Leur hauteur ne dépend pas de ce choix : il ne peut pas osciller.
 */
function useColonne(phrase: number, u: number) {
  const ref = useRef<HTMLDivElement>(null)
  const [contenu, setContenu] = useState(0)
  const colonne = contenu > phrase
  // À chaque rendu : un repère de plus ou de moins change la hauteur. Elle n'est gardée que si elle a bougé.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const el = ref.current
    const active = el?.parentElement
    const page = active?.parentElement
    if (!el || !active || !page) return
    const haut = [...el.children].reduce((h, c) => h + (c as HTMLElement).offsetHeight, 0) + 16 * u
    if (Math.abs(haut - contenu) > 1) setContenu(haut)
    if (!colonne) {
      el.style.top = el.style.height = ''
      return
    }
    const puis = page.lastElementChild as HTMLElement
    const bas = puis.offsetTop - active.offsetTop - haut
    el.style.top = `${Math.round(Math.max(-active.offsetTop, Math.min(0, bas)))}px`
    el.style.height = `${Math.round(haut)}px`
  })
  return [colonne, ref] as const
}

/** Ce qu'on peut faire ensuite : tracé, un appui le peint. */
function Puis({ ecriture, modules }: { ecriture: ReturnType<typeof useEcriture>; modules: Module[] }) {
  const [survol, setSurvol] = useState<{ module: Module; x: number } | null>(null)
  return (
    <div className={styles.puis} data-chiffres role="group" aria-label="Ajouter un exercice">
      <span aria-hidden="true">puis</span>
      {modules.map((module, i) => (
        <button
          key={module}
          type="button"
          aria-label={`Ajouter : ${nomDuModule(module)}`}
          aria-keyshortcuts={String(i + 1)}
          onPointerEnter={(e) =>
            setSurvol({ module, x: Math.max(0, e.clientX - e.currentTarget.getBoundingClientRect().left) })
          }
          onPointerLeave={() => setSurvol(null)}
          onClick={() => {
            setSurvol(null)
            ecriture.ajouter(module)
          }}
        >
          <Pochoir
            texte={nomDuModule(module)}
            peint={false}
            couleur={TEINTES[module]}
            main={survol?.module === module ? survol.x : null}
            muet
          />
          <kbd aria-hidden="true">{i + 1}</kbd>
        </button>
      ))}
      <Enleve ecriture={ecriture} />
    </div>
  )
}
