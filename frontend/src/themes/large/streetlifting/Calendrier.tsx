import { useEffect, useMemo, useRef, useState } from 'react'

import { useNavigate } from 'react-router'

import type { PeriodeColoree, SeanceLue, SeancePrevue } from '../../../api/types'
import { depuisIso } from '../../../commun/format'
import {
  type DuCalendrier,
  estFaite,
  memeSeance,
  nomDe,
  peutAller,
} from '../../../espaces/streetlifting/changements'
import { TYPES_SEANCE } from '../../../espaces/streetlifting/types'
import { compterLeMois, parDate, useCalendrier } from '../../../espaces/streetlifting/useCalendrier'
import type { Brouillon } from '../../../espaces/streetlifting/usePeriode'
import { useTheme } from '../../contexte'
import { Marque } from '../pieces/Marque'
import styles from './Calendrier.module.css'
import { Corbeille } from './calendrier/Corbeille'
import { FicheFaite, FichePeriode, FichePrevue } from './calendrier/Fiche'
import { aPeindre, oublier } from './calendrier/fraiche'
import {
  cleDe,
  cleFaite,
  clePrevue,
  type Etat,
  ETATS,
  type Inscrite,
  inscrire,
  joursLibres,
  seanceDe,
} from './calendrier/mise'
import { type GestesDuMois, type Page, Registre } from './calendrier/Registre'
import { useEclat } from './calendrier/useEclat'
import { useEnMain } from './calendrier/useEnMain'

const MOIS = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' })
const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche']
/** Un mois pas encore lu s'affiche quand même, vide, si l'appli tarde. */
const PATIENCE = 400
/** Le temps que la peinture soit grattée, avant de vraiment supprimer. */
const GRATTAGE = 300

type Isole = { etat: Etat } | { type: Inscrite['type'] }

/**
 * Le calendrier, peint sur la coque : ce qui est fait est peint plein, ce qui vient est tracé, ce qui est à
 * rattraper flotte en pavillon. Une séance s'ouvre dans la semaine, se déplace à la main, se modifie et se
 * supprime sans quitter le mois.
 */
export function CalendrierLarge() {
  // La séance qu'on vient d'enregistrer : le calendrier s'ouvre sur elle et la peint en dernier.
  const [fraiche] = useState(aPeindre)
  useEffect(oublier, [])
  const c = useCalendrier({ depart: fraiche?.date, voisins: true })
  const naviguer = useNavigate()
  const { animation } = useTheme()
  const eclat = useEclat()
  const { coloriage, jour } = c
  const boite = useRef<HTMLDivElement>(null)

  /* Le mois dessiné : le nouveau ne remplace l'ancien qu'une fois lu, pour n'être peint qu'une fois. */
  const [dessine, setDessine] = useState<Page['vu'] | null>(null)
  const [tard, setTard] = useState<Page['vu'] | null>(null)
  const pret = c.aJour || c.erreurs.length > 0 || tard === c.vu
  if (pret && dessine !== c.vu) setDessine(c.vu)
  useEffect(() => {
    if (pret) return
    const attendre = window.setTimeout(() => setTard(c.vu), PATIENCE)
    return () => window.clearTimeout(attendre)
  }, [pret, c.vu])

  /* Une séance posée est à son nouveau jour tout de suite, sans attendre la réponse de l'appli. */
  const [posee, setPosee] = useState<{
    seance: DuCalendrier
    au: string
    avant: SeanceLue[] | SeancePrevue[]
  } | null>(null)
  const planning = useMemo(() => {
    if (posee?.avant !== c.planning || estFaite(posee.seance)) return c.planning
    const cle = clePrevue(posee.seance)
    return [
      ...c.planning.filter((p) => clePrevue(p) !== cle),
      { ...posee.seance, date: posee.au, statut: 'prevue' as const },
    ]
  }, [c.planning, posee])
  const seances = useMemo(() => {
    if (posee?.avant !== c.seances || !estFaite(posee.seance)) return c.seances
    const { seance, au } = posee
    return [...c.seances.filter((s) => s.id !== seance.id), { ...seance, date: au }]
  }, [c.seances, posee])
  const inscrites = useMemo(() => parDate(inscrire(seances, planning)), [seances, planning])

  function poser(s: DuCalendrier, au: string) {
    setRevenue(null)
    setPosee({ seance: s, au, avant: estFaite(s) ? c.seances : c.planning })
    // Refusée ou à confirmer : elle reprend sa place, et sa fiche dit pourquoi.
    void c.poser(s, au).then((fait) => {
      if (fait) return
      setPosee(null)
      if (s.date < c.debut || s.date > c.fin) c.allerA(s.date)
    })
  }

  /* Une séance supprimée est grattée tout de suite ; rétablie, elle est repeinte. */
  const [partante, setPartante] = useState<string | null>(null)
  const [revenue, setRevenue] = useState<string | null>(null)
  async function supprimer(s: DuCalendrier) {
    setPosee(null)
    setPartante(cleDe(s))
    if (animation === 'cinema') await new Promise((r) => window.setTimeout(r, GRATTAGE))
    const issue = await c.supprimer(s)
    if (!issue.fait) setPartante(null)
    return issue
  }

  /* La période en cours de choix ou de réglage se voit sur le mois avant d'être enregistrée. */
  const [reglee, setReglee] = useState<{ p: Brouillon; avant?: PeriodeColoree[] } | null>(null)
  const { periodeOuverte } = c
  const debutChoisi = coloriage.zone?.debut
  const finChoisie = coloriage.zone?.fin
  const periodes = useMemo(() => {
    const enCours: Brouillon | null =
      debutChoisi && finChoisie
        ? { debut: debutChoisi, fin: finChoisie }
        : periodeOuverte
          ? { ...periodeOuverte, ...reglee?.p }
          : reglee?.avant === c.periodes
            ? reglee.p
            : null
    if (!enCours) return c.periodes
    const p: PeriodeColoree = { id: -1, libelle: '', couleur: 'turquoise', ...enCours }
    return [...c.periodes.filter((x) => x.id !== p.id), p]
  }, [c.periodes, debutChoisi, finChoisie, periodeOuverte, reglee])

  const page = useMemo<Page | null>(
    () => (dessine === c.vu ? { vu: c.vu, grille: c.grille, inscrites, periodes, lu: c.aJour } : null),
    [dessine, c.vu, c.grille, inscrites, periodes, c.aJour],
  )
  /** Le mois d'avant reste en place, tel quel, le temps que le suivant soit lu. */
  const [derniere, setDerniere] = useState<Page | null>(null)
  if (page && page !== derniere) setDerniere(page)

  const [isole, setIsole] = useState<Isole | null>(null)
  const { aPoser, aSupprimer } = c
  const montre = (s: Inscrite) => !isole || ('etat' in isole ? s.etat === isole.etat : s.type === isole.type)
  const isoler = (choix: Isole) =>
    setIsole((deja) => (JSON.stringify(deja) === JSON.stringify(choix) ? null : choix))
  const isolee = (choix: Isole) => JSON.stringify(isole) === JSON.stringify(choix)

  /* ---- Ce qui est ouvert, un seul à la fois ---- */
  const ouverte = c.periodeOuverte
    ? { cle: `r${c.periodeOuverte.id ?? 'neuve'}`, date: c.periodeOuverte.debut }
    : c.prevueOuverte
      ? { cle: clePrevue(c.prevueOuverte.prevue), date: c.prevueOuverte.prevue.date }
      : c.ouverte
        ? { cle: cleFaite(c.ouverte.id), date: c.ouverte.date }
        : null
  const cle = ouverte?.cle ?? null
  const [aEcrire, setAEcrire] = useState(false)
  function fermer() {
    setAEcrire(false)
    c.setASupprimer(null)
    c.setAPoser(null)
    c.setOuverte(null)
    c.setPrevueOuverte(null)
    c.setPeriodeOuverte(null)
    setReglee(null)
  }
  function ouvrir(s: Inscrite) {
    const deja = cle === s.cle
    fermer()
    if (deja) return
    if (s.faite) c.setOuverte(s.faite)
    else if (s.prevue) c.setPrevueOuverte({ prevue: s.prevue })
  }
  /** La séance ouverte, si c'en est une. */
  const lue = c.ouverte ?? c.prevueOuverte?.prevue ?? null
  const gestes: GestesDuMois = {
    modifier: (s) => {
      if (estFaite(s)) return void naviguer(`/streetlifting/saisie/${s.id}`)
      fermer()
      setAEcrire(true)
      c.setPrevueOuverte({ prevue: s })
    },
    deplacer: (s) => {
      fermer()
      coloriage.arreter()
      c.setAPoser(s)
    },
    demander: (s) => {
      // Une autre séance est ouverte : sa fiche se referme, la question se pose sous celle-ci.
      if (s && lue && !memeSeance(s, lue)) fermer()
      setPartante(null)
      c.setASupprimer(s)
    },
    supprimer,
    enQuestion: aSupprimer && !(lue && memeSeance(aSupprimer, lue)) ? cleDe(aSupprimer) : null,
  }
  const suppression = {
    demandee: aSupprimer !== null && lue !== null && memeSeance(aSupprimer, lue),
    demander: (oui: boolean) => gestes.demander(oui ? lue : null),
    supprimer: () => supprimer(lue!),
  }
  function ouvrirPeriode(p: PeriodeColoree) {
    fermer()
    if (cle !== `r${p.id}`) c.setPeriodeOuverte(p)
  }
  function deplacer(tourner: () => void) {
    // Une période en train d'être réglée reste ouverte ; une séance se referme avec son mois.
    c.setOuverte(null)
    c.setPrevueOuverte(null)
    tourner()
  }

  // En se refermant, la fiche rend la main à la séance d'où elle vient.
  const avant = useRef<string | null>(null)
  useEffect(() => {
    const etait = avant.current
    avant.current = cle
    if (cle || !etait) return
    const active = document.activeElement
    if (active && active !== document.body && !active.closest('[data-fiche]')) return
    const chercher = (selecteur: string) => boite.current?.querySelector<HTMLElement>(selecteur)
    const retour = chercher(
      `[data-cle="${etait}"], [data-periode-id="${etait.slice(1)}"]:not([tabindex="-1"])`,
    )
    ;(retour ?? chercher('[data-annuler]') ?? chercher('[data-colorier]'))?.focus({ preventScroll: true })
  }, [cle])

  // Ce qui avait le focus vient de partir : « Annuler » prend le relais.
  useEffect(() => {
    if (c.annonce?.revenir && document.activeElement === document.body)
      boite.current?.querySelector<HTMLElement>('[data-annuler]')?.focus({ preventScroll: true })
  }, [c.annonce])

  /* ---- À rattraper : le compte mène à la suivante, même dans un autre mois ---- */
  const [visee, setVisee] = useState<string | null>(null)
  function rattraper() {
    const i = c.retards.findIndex((r) => clePrevue(r) === cle)
    const suivante = c.retards[(i + 1) % c.retards.length]
    if (!suivante) return
    fermer()
    c.setFiltre(null)
    setIsole(null)
    if (suivante.date < c.debut || suivante.date > c.fin) c.allerA(suivante.date)
    setVisee(clePrevue(suivante))
  }
  if (visee && c.aJour) {
    const prevue = c.planning.find((p) => clePrevue(p) === visee)
    if (prevue) {
      setVisee(null)
      c.setPrevueOuverte({ prevue })
    }
  }

  /* ---- Une séance en main ---- */
  const [enMain, setEnMain] = useState<DuCalendrier | null>(null)
  const trouver = (cle: string) => {
    const s = [...inscrites.values()].flat().find((x) => x.cle === cle)
    return s ? seanceDe(s) : null
  }
  const [cible, setCible] = useState<string | null>(null)
  const main = useEnMain({
    peut: (cle, iso) => {
      const s = enMain ?? trouver(cle)
      return s !== null && peutAller(s, iso, jour)
    },
    animation,
    prise: (prise) => {
      fermer()
      setEnMain(trouver(prise))
    },
    viser: setCible,
    tourner: c.deplacer,
    lachee: (_, au) => {
      setCible(null)
      setEnMain(null)
      if (enMain && au) poser(enMain, au)
    },
  })

  /* Échap défait un seul geste à la fois ; quand il n'y a rien à défaire, la coque ramène à l'accueil. */
  useEffect(() => {
    const auClavier = (e: globalThis.KeyboardEvent) => {
      if (e.defaultPrevented) return
      // Une fiche ouverte se lit : la flèche qui ramène à l'accueil attend qu'elle soit refermée.
      if (e.key === 'ArrowRight' && cle && !(e.target as HTMLElement).closest('input, select')) {
        e.preventDefault()
        return
      }
      if (e.key !== 'Escape') return
      if (main.tient()) main.abandonner()
      else if (aPoser) c.setAPoser(null)
      else if (coloriage.actif) coloriage.arreter()
      else if (cle) fermer()
      else if (isole) setIsole(null)
      else return
      e.preventDefault()
    }
    document.addEventListener('keydown', auClavier)
    return () => document.removeEventListener('keydown', auClavier)
  })

  const comptes = useMemo(() => compterLeMois(c.vu.mois, seances, planning), [c.vu.mois, seances, planning])
  /** Pendant qu'un mois se lit, les comptes du précédent restent : un zéro passager serait faux. */
  const [comptesLus, setComptesLus] = useState<typeof comptes | null>(null)
  if (c.aJour && comptesLus !== comptes) setComptesLus(comptes)
  const libres = useMemo(
    () => (cle ? joursLibres(jour, inscrites, c.prevueOuverte?.prevue.date ?? '', c) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- seuls le début et la fin de `c` sont lus
    [cle, jour, inscrites, c.prevueOuverte, c.debut, c.fin],
  )
  const reglerPeriode = useMemo(() => (p: Brouillon) => setReglee({ p }), [])

  const fiche = c.periodeOuverte ? (
    <FichePeriode
      brouillon={c.periodeOuverte}
      montrer={reglerPeriode}
      fait={(phrase, effacee) => {
        // Enregistrée, elle garde sa peinture le temps d'être relue ; effacée, elle s'en va.
        setReglee((r) => (effacee ? null : { p: { ...periodeOuverte!, ...r?.p }, avant: c.periodes }))
        c.periodeChangee(phrase)
      }}
      fermer={fermer}
    />
  ) : c.prevueOuverte ? (
    <FichePrevue
      prevue={c.prevueOuverte.prevue}
      proposition={c.prevueOuverte.proposition ?? null}
      libres={libres}
      exercices={c.exercices}
      aEcrire={aEcrire}
      fait={(phrase) => c.change(phrase, c.prevueOuverte?.prevue ?? null)}
      modifiee={(phrase) => {
        const s = c.prevueOuverte!.prevue
        c.change(phrase, s, `« ${s.titre} » reprend ses exercices d’avant`)
      }}
      fermer={fermer}
      suppression={suppression}
    />
  ) : c.ouverte ? (
    <FicheFaite
      seance={c.ouverte}
      exercices={c.exercices}
      fermer={fermer}
      suppression={suppression}
      deplacer={() => gestes.deplacer(c.ouverte!)}
    />
  ) : null

  const ici = c.vu.annee === depuisIso(jour).getFullYear() && c.vu.mois === depuisIso(jour).getMonth()
  const colonneIci = ici ? (depuisIso(jour).getDay() + 6) % 7 : -1
  const nomDuMois = MOIS.format(new Date(c.vu.annee, c.vu.mois, 1))
  const attend = tard === c.vu && !c.aJour && c.erreurs.length === 0
  const vide = c.aJour && inscrites.size === 0
  const choisit = coloriage.actif || aPoser !== null

  return (
    <div
      ref={boite}
      className={styles.calendrier}
      style={{ '--eclat': eclat } as React.CSSProperties}
      data-coloriage={coloriage.actif || undefined}
      data-annonce={c.annonce || vide || attend ? '' : undefined}
    >
      <div className={styles.barre}>
        <h2 className={styles.mois} aria-live="polite">
          <span key={c.vu.tour} data-sens={c.vu.sens}>
            {nomDuMois}
          </span>
        </h2>
        {!choisit && comptesLus && (
          <div className={styles.comptes}>
            <Compte
              etat="faite"
              nombre={comptesLus.faite}
              nom={comptesLus.faite > 1 ? 'faites' : 'faite'}
              isole={isolee({ etat: 'faite' })}
              choisir={() => isoler({ etat: 'faite' })}
            />
            <Compte
              etat="prevue"
              nombre={comptesLus.prevue}
              nom="à venir"
              isole={isolee({ etat: 'prevue' })}
              choisir={() => isoler({ etat: 'prevue' })}
            />
            {c.retards.length > 0 && (
              <Compte etat="a_rattraper" nombre={c.retards.length} nom="à rattraper" choisir={rattraper} />
            )}
          </div>
        )}
        <p role="status" className={styles.question}>
          {aPoser && `« ${nomDe(aPoser)} » passe à quel jour ?`}
          {coloriage.actif && (coloriage.depart ? 'Jusqu’à quel jour ?' : 'À partir de quel jour ?')}
        </p>
        <div className={styles.commandes}>
          <button
            type="button"
            className={styles.bouton}
            data-tourne={-1}
            aria-label="Mois précédent"
            onClick={() => deplacer(() => c.deplacer(-1))}
          >
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="M12.5 4 6.5 10l6 6" />
            </svg>
          </button>
          <button type="button" className={styles.bouton} onClick={() => deplacer(c.revenirAujourdhui)}>
            Aujourd’hui
          </button>
          <button
            type="button"
            className={styles.bouton}
            data-tourne={1}
            aria-label="Mois suivant"
            onClick={() => deplacer(() => c.deplacer(1))}
          >
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="m7.5 4 6 6-6 6" />
            </svg>
          </button>
          <span className={styles.filtre} data-actif={c.filtre !== null || undefined}>
            <select
              className={styles.bouton}
              aria-label="Filtrer par exercice"
              value={c.filtre ?? ''}
              onChange={(e) => {
                fermer()
                c.setFiltre(e.target.value ? Number(e.target.value) : null)
              }}
            >
              <option value="">Tous les exercices</option>
              {c.exercices.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.nom}
                </option>
              ))}
            </select>
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="m5 8 5 5 5-5" />
            </svg>
          </span>
          <button
            type="button"
            className={styles.bouton}
            data-colorier
            aria-label={choisit ? undefined : 'Colorier une période'}
            aria-pressed={choisit}
            onClick={() => {
              fermer()
              if (coloriage.actif) coloriage.arreter()
              else if (!aPoser) coloriage.commencer()
            }}
          >
            {choisit ? (
              'Annuler'
            ) : (
              <>
                Colorier<span className={styles.long}> une période</span>
              </>
            )}
          </button>
        </div>
      </div>

      {c.erreurs.length > 0 && (
        <div role="alert" className={styles.erreurs}>
          {[...new Set(c.erreurs)].map((message) => (
            <p key={message}>{message}</p>
          ))}
        </div>
      )}

      <div role="table" aria-label="Séances du mois" className={styles.table}>
        <div role="row" className={styles.tetes}>
          {JOURS.map((j, i) => (
            <span key={j} role="columnheader" data-ici={i === colonneIci || undefined}>
              {j}
            </span>
          ))}
        </div>
        {derniere && (
          <Registre
            page={derniere}
            jour={jour}
            blocs={c.blocs}
            animation={animation}
            montre={montre}
            ouverte={ouverte}
            fiche={fiche}
            coloriage={coloriage}
            main={main}
            enMain={enMain}
            cible={cible}
            aPoser={aPoser}
            poser={(iso) => aPoser && poser(aPoser, iso)}
            posee={posee ? cleDe(posee.seance) : null}
            fraiche={fraiche ? cleFaite(fraiche.id) : null}
            partante={partante}
            revenue={revenue}
            gestes={gestes}
            ouvrir={ouvrir}
            ouvrirPeriode={ouvrirPeriode}
          />
        )}
      </div>

      <footer className={styles.pied}>
        <div role="status" className={styles.annonce}>
          {c.annonce ? (
            <div key={c.annonce.phrase}>
              <span>{c.annonce.phrase}</span>
              {c.annonce.revenir && (
                <button
                  type="button"
                  data-annuler
                  onClick={() => {
                    setPosee(null)
                    setPartante(null)
                    setRevenue(partante)
                    void c.annonce?.revenir?.()
                  }}
                >
                  Annuler
                </button>
              )}
              <button type="button" aria-label="Fermer le message" onClick={() => c.setAnnonce(null)}>
                <svg viewBox="0 0 20 20" aria-hidden="true">
                  <path d="m5 5 10 10M15 5 5 15" />
                </svg>
              </button>
            </div>
          ) : (
            (vide || attend) && (
              <p>
                {attend
                  ? 'Lecture du mois…'
                  : c.filtre === null
                    ? 'Aucune séance ce mois-ci'
                    : 'Aucune séance avec cet exercice ce mois-ci'}
              </p>
            )
          )}
        </div>
        <Corbeille
          seances={c.supprimees}
          remettre={(s) => {
            setPartante(null)
            setRevenue(
              s.seance_id != null
                ? cleFaite(s.seance_id)
                : clePrevue({ bloc_id: s.bloc_id ?? 0, rang_modele: s.rang_modele ?? 0 }),
            )
            if (s.date < c.debut || s.date > c.fin) c.allerA(s.date)
            void c.remettre(s)
          }}
        />
        <ul className={styles.types} aria-label="Types de séance">
          {(Object.keys(TYPES_SEANCE) as Inscrite['type'][]).map((type) => (
            <li key={type}>
              <button type="button" aria-pressed={isolee({ type })} onClick={() => isoler({ type })}>
                <Marque type={type} forme="peinte" />
                {TYPES_SEANCE[type]}
              </button>
            </li>
          ))}
          {comptesLus && comptesLus.abandonnee > 0 && (
            <li>
              <button
                type="button"
                data-barree
                aria-pressed={isolee({ etat: 'abandonnee' })}
                onClick={() => isoler({ etat: 'abandonnee' })}
              >
                {comptesLus.abandonnee > 1 ? 'Abandonnées' : 'Abandonnée'}
              </button>
            </li>
          )}
        </ul>
      </footer>
    </div>
  )
}

/** Un compte du mois, dans la peinture de ce qu'il compte : c'est aussi la légende des états. */
function Compte({
  etat,
  nombre,
  nom,
  isole,
  choisir,
}: {
  etat: Etat
  nombre: number
  nom: string
  /** Absent pour un bouton qui mène quelque part au lieu d'isoler. */
  isole?: boolean
  choisir: () => void
}) {
  return (
    <button type="button" data-etat={etat} aria-pressed={isole} title={ETATS[etat]} onClick={choisir}>
      <b>{nombre}</b> {nom}
    </button>
  )
}
