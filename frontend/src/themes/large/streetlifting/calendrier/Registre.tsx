import { AnimatePresence, motion } from 'motion/react'
import {
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'

import type { PeriodeColoree } from '../../../../api/types'
import { dateCourte, dateLongue, depuisIso, isoLocal } from '../../../../commun/format'
import { ConfirmerSuppression, GestesSeance } from '../../../../espaces/streetlifting/AgirSurSeance'
import { type DuCalendrier, type Issue, peutAller } from '../../../../espaces/streetlifting/changements'
import { blocDuJour, type PeriodeBloc, TYPES_BLOC } from '../../../../espaces/streetlifting/chronologie'
import { periodesDuJour } from '../../../../espaces/streetlifting/periodes'
import { TYPES_SEANCE } from '../../../../espaces/streetlifting/types'
import { useApproche } from '../../../../espaces/streetlifting/useApproche'
import type { MoisAffiche } from '../../../../espaces/streetlifting/useCalendrier'
import type { useColoriage } from '../../../../espaces/streetlifting/useColoriage'
import type { NiveauAnimation } from '../../../types'
import { Marque } from '../../pieces/Marque'
import { Fanal } from './Fanal'
import { mesurer } from './mesurer'
import {
  cleDe,
  dansCombien,
  type Disposition,
  disposer,
  ETATS,
  type Inscrite,
  type Mode,
  type RubanPose,
  seanceDe,
} from './mise'
import styles from './Registre.module.css'
import { type Cadre, useCadre } from './useCadre'
import type { useEnMain } from './useEnMain'
import { useGlissement } from './useGlissement'

export interface Page {
  vu: MoisAffiche
  grille: readonly (readonly string[])[]
  inscrites: ReadonlyMap<string, Inscrite[]>
  periodes: readonly PeriodeColoree[]
  /** Tout est lu : ce qui manque n'arrivera plus. */
  lu: boolean
}

interface Props {
  page: Page
  jour: string
  blocs: readonly PeriodeBloc[]
  animation: NiveauAnimation
  /** Ce qu'on a choisi de voir seul : le reste s'efface à demi. */
  montre: (s: Inscrite) => boolean
  /** La clé de ce qui est ouvert, et le jour sous lequel la fiche se glisse. */
  ouverte: { cle: string; date: string; fin?: string } | null
  fiche: ReactNode
  coloriage: ReturnType<typeof useColoriage>
  main: ReturnType<typeof useEnMain>
  /** La séance en main, et le jour visé. */
  enMain: DuCalendrier | null
  cible: string | null
  /** La séance dont on choisit le jour d'un clic : chaque jour possible devient un bouton. */
  aPoser: DuCalendrier | null
  poser: (iso: string) => void
  /** Vient d'être posée, ou d'être enregistrée. */
  posee: string | null
  fraiche: string | null
  /** S'en va, ou vient d'être rétablie. */
  partante: string | null
  revenue: string | null
  gestes: GestesDuMois
  ouvrir: (s: Inscrite) => void
  ouvrirPeriode: (p: PeriodeColoree) => void
}

/** Ce qu'une séance fait depuis le mois, sans s'ouvrir. */
export interface GestesDuMois {
  modifier: (s: DuCalendrier) => void
  deplacer: (s: DuCalendrier) => void
  /** Demander, puis supprimer pour de bon. */
  demander: (s: DuCalendrier | null) => void
  supprimer: (s: DuCalendrier) => Promise<Issue>
  /** La séance dont on demande ce qu'on en fait, quand sa fiche n'est pas ouverte. */
  enQuestion: string | null
}

/** Le mois, peint sur la coque : une virure de tôle par semaine, de bord à bord. */
export function Registre({ page, ...reste }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const cadre = useCadre(ref)
  const { animation } = reste
  const glisse = animation === 'cinema' ? 1 : 0
  const duree = { cinema: 0.24, sobre: 0.2, immobile: 0 }[animation]
  return (
    <div ref={ref} className={styles.registre} onKeyDown={auxFleches}>
      <AnimatePresence custom={page.vu.sens * glisse} initial={false}>
        <motion.div
          key={page.vu.tour}
          className={styles.page}
          custom={page.vu.sens * glisse}
          variants={VIRAGE}
          initial="entre"
          animate="la"
          exit="sort"
          transition={{ duration: duree, delay: glisse * 0.06, ease: [0.3, 0.7, 0.4, 1] }}
        >
          <Toile page={page} cadre={cadre} {...reste} />
        </motion.div>
      </AnimatePresence>
    </div>
  )
}

const VIRAGE = {
  entre: (sens: number) => ({ x: `${sens * 5}vw`, opacity: 0 }),
  la: { x: '0vw', opacity: 1 },
  // L'ancien mois s'en va d'abord : deux mois lisibles à la fois se brouilleraient.
  sort: (sens: number) => ({ x: `${sens * -3}vw`, opacity: 0, transition: { duration: 0.1 } }),
}

/** Des flèches pour aller d'une séance à l'autre, ou d'un jour à l'autre pendant un coloriage. */
function auxFleches(e: KeyboardEvent<HTMLElement>) {
  const pas = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]
  const ici = (e.target as HTMLElement).closest<HTMLElement>('[data-choix], [data-cle]')
  if (!pas || !ici || e.ctrlKey || e.metaKey || e.altKey) return
  e.preventDefault()
  const tous = [
    ...e.currentTarget.querySelectorAll<HTMLElement>(ici.dataset.choix ? '[data-choix]' : '[data-cle]'),
  ]
  let but: HTMLElement | undefined
  if (ici.dataset.choix) {
    // Tous les jours ne se proposent pas toujours : on passe par-dessus ceux qui manquent.
    const d = depuisIso(ici.dataset.choix)
    for (let i = 0; i < 6 && !but; i++) {
      d.setDate(d.getDate() + pas)
      but = tous.find((el) => el.dataset.choix === isoLocal(d))
    }
  } else if (Math.abs(pas) === 1) but = tous[tous.indexOf(ici) + pas]
  else {
    // La séance la plus proche dans la colonne, en changeant de semaine.
    const place = (el: HTMLElement) => ({ s: Number(el.dataset.semaine), c: Number(el.dataset.colonne) })
    const [d, sens] = [place(ici), Math.sign(pas)]
    but = tous
      .filter((el) => (place(el).s - d.s) * sens > 0)
      .toSorted((a, b) => {
        const [x, y] = [place(a), place(b)]
        return (x.s - y.s) * sens || Math.abs(x.c - d.c) - Math.abs(y.c - d.c)
      })[0]
  }
  but?.focus()
}

function Toile({
  page,
  cadre,
  jour,
  blocs,
  animation,
  montre,
  ouverte,
  fiche,
  coloriage,
  main,
  enMain,
  cible,
  aPoser,
  poser,
  posee,
  fraiche,
  partante,
  revenue,
  gestes,
  ouvrir,
  ouvrirPeriode,
}: Props & { cadre: Cadre }) {
  const { vu, grille, inscrites, periodes, lu } = page
  const ref = useRef<HTMLDivElement>(null)

  const prochaine = useMemo(
    () => [...inscrites.values()].flat().find((s) => s.etat === 'prevue' && s.date >= jour)?.cle ?? null,
    [inscrites, jour],
  )
  /** La semaine où la fiche s'ouvre ; une période hors du mois s'ouvre au bord le plus proche. */
  const semaineOuverte = useMemo(() => {
    if (!ouverte) return -1
    const i = grille.findIndex((s) => s[6]! >= ouverte.date)
    return i < 0 ? grille.length - 1 : i
  }, [grille, ouverte])

  const mise = useMemo(
    () =>
      disposer({
        grille,
        jour,
        inscrites,
        prochaine,
        periodes,
        ouverte: semaineOuverte,
        ...cadre,
        largeur: mesurer,
      }),
    [grille, jour, inscrites, prochaine, periodes, semaineOuverte, cadre],
  )
  useGlissement(ref, mise, `${vu.tour}`, animation)

  /** Le temps que le mois se peigne : ce qui arrive ensuite n'a pas à recommencer. */
  const [entree, setEntree] = useState(true)
  useEffect(() => {
    const fin = window.setTimeout(() => setEntree(false), lu ? 900 : 4000)
    return () => window.clearTimeout(fin)
  }, [lu])
  const rangs = useMemo(() => new Map([...inscrites.values()].flat().map((s, i) => [s.cle, i])), [inscrites])

  // Une fenêtre trop basse fait défiler le mois : la semaine ouverte vient sous les yeux.
  const defile = mise.total > cadre.h + 1
  const hautOuvert = semaineOuverte < 0 ? null : (mise.semaines[semaineOuverte]?.haut ?? null)
  useLayoutEffect(() => {
    const page = ref.current?.parentElement
    if (page && defile && hautOuvert !== null) page.scrollTo?.({ top: hautOuvert - 6 })
  }, [defile, hautOuvert])

  // Au clavier, choisir un jour part du plus proche de celui qu'elle quitte.
  useEffect(() => {
    if (!aPoser) return
    const loin = (el: HTMLElement) =>
      Math.abs(depuisIso(el.dataset.choix!).getTime() - depuisIso(aPoser.date).getTime())
    const jours = [...(ref.current?.querySelectorAll<HTMLElement>('[data-choix]') ?? [])]
    jours.toSorted((a, b) => loin(a) - loin(b))[0]?.focus({ preventScroll: true })
  }, [aPoser, vu])

  /** Au doigt, colorier glisse aussi : la souris, elle, passe par chaque jour. */
  const doigt = useRef<{ id: number; de: string; vise: string } | null>(null)
  const jourSous = (e: PointerEvent) =>
    document.elementFromPoint?.(e.clientX, e.clientY)?.closest<HTMLElement>('[data-case]')?.dataset.case ??
    null
  const auDoigt = {
    onPointerDown: (e: PointerEvent) => {
      const de = e.pointerType === 'mouse' ? null : jourSous(e)
      doigt.current = de ? { id: e.pointerId, de, vise: de } : null
    },
    onPointerMove: (e: PointerEvent) => {
      const d = doigt.current
      const iso = d?.id === e.pointerId ? jourSous(e) : null
      if (!d || !iso || iso === d.vise) return
      if (!coloriage.depart) coloriage.prendre(d.de)
      d.vise = iso
      coloriage.viser(iso)
    },
    onPointerUp: () => {
      const d = doigt.current
      doigt.current = null
      if (d && d.vise !== d.de) coloriage.prendre(d.vise)
    },
  }

  const { l, u } = cadre
  const marge = 72 * u
  const col = Math.max(0, (l - 2 * marge) / 7)
  const semaineIci = grille.findIndex((s) => s.includes(jour))
  const lumiere = mise.semaines[semaineIci]
  const bouge = enMain ?? aPoser
  const cleEnMain = enMain && cleDe(enMain)

  return (
    <div
      ref={ref}
      className={styles.toile}
      style={{ height: mise.total }}
      data-entree={entree || undefined}
      data-coloriage={coloriage.actif || undefined}
      data-choisir={aPoser ? '' : undefined}
      {...(coloriage.actif && auDoigt)}
    >
      {lumiere && (
        <div
          className={styles.lumiere}
          aria-hidden="true"
          data-glisse-cle="lumiere"
          data-glisse="etire"
          style={
            {
              top: lumiere.haut,
              height: lumiere.bande,
              '--lx': `${marge + lumiere.jours.indexOf(jour) * col + 26 * u}px`,
            } as CSSProperties
          }
        >
          <i />
          <i />
        </div>
      )}
      {mise.semaines.map((s, i) => (
        <div
          key={s.jours[0]}
          role="rowgroup"
          className={styles.semaine}
          data-mode={s.mode}
          data-glisse-cle={s.jours[0]}
          style={{ top: s.haut, height: s.hauteur }}
        >
          <div role="row" className={styles.jours} style={{ height: s.bande }}>
            {s.jours.map((iso, c) => {
              const duJour = periodesDuJour([...periodes], iso)
              const bloc = blocDuJour([...blocs], iso, jour)
              const ici = iso === jour
              const les = inscrites.get(iso) ?? []
              const contexte = [
                ...duJour.map((p) => p.libelle),
                ...(bloc ? [`${TYPES_BLOC[bloc.type]} — ${bloc.nom}`] : []),
              ].filter(Boolean)
              return (
                <div
                  key={iso}
                  role="cell"
                  aria-label={dateLongue(iso)}
                  aria-current={ici ? 'date' : undefined}
                  className={styles.jour}
                  data-case={iso}
                  data-ici={ici || undefined}
                  data-hors={Number(iso.slice(5, 7)) !== vu.mois + 1 || undefined}
                  data-passe={(bouge && iso !== bouge.date && !peutAller(bouge, iso, jour)) || undefined}
                  data-vise={(enMain && cible === iso) || undefined}
                  title={contexte.join('\n') || undefined}
                >
                  <span className={styles.repere}>
                    {ici && s.mode !== 'repliee' && <Fanal className={styles.fanal} />}
                    <span className={styles.numero} aria-hidden="true">
                      {Number(iso.slice(8))}
                    </span>
                  </span>
                  <div className={styles.pile}>
                    {ici && les.length === 0 && !(enMain && cible === iso) && (
                      <p className={styles.libre}>aujourd’hui</p>
                    )}
                    {les.map((x, n) => (
                      <Seance
                        key={x.cle}
                        s={x}
                        mode={s.mode}
                        ecriture={mise.ecritures.get(x.cle)!}
                        hauteur={
                          s.mode === 'grande' ? mise.ecritures.get(x.cle)!.hauteur : mise.uneLigne[s.mode]
                        }
                        quand={x.cle === prochaine ? dansCombien(jour, x.date) : null}
                        // Au pied de la coque, ce qui s'ouvre va vers le haut ; en bout de semaine, vers la gauche.
                        vers={`${i > 0 && (i === grille.length - 1 || n < les.length - 1) ? 'haut' : 'bas'} ${c > 4 ? 'gauche' : 'droite'}`}
                        rang={rangs.get(x.cle) ?? 0}
                        semaine={i}
                        colonne={c}
                        eteinte={!montre(x)}
                        ouverte={ouverte?.cle === x.cle}
                        partie={cleEnMain === x.cle}
                        choisie={aPoser !== null && cleDe(aPoser) === x.cle}
                        partante={partante === x.cle}
                        revenue={revenue === x.cle}
                        gestes={bouge ? null : gestes}
                        posee={posee === x.cle}
                        fraiche={fraiche === x.cle}
                        inactive={coloriage.actif || aPoser !== null}
                        main={main}
                        ouvrir={ouvrir}
                      />
                    ))}
                    {enMain && cible === iso && (
                      <span className={styles.place} data-place aria-hidden="true" />
                    )}
                  </div>
                  {s.rubans
                    .filter((r) => r.depart === c)
                    .map((r) => (
                      <Periode
                        key={r.periode.id}
                        r={r}
                        ouverte={ouverte?.cle === `r${r.periode.id}`}
                        inactive={coloriage.actif}
                        ouvrir={ouvrirPeriode}
                      />
                    ))}
                  {coloriage.actif && (
                    <button
                      type="button"
                      className={styles.choix}
                      data-choix={iso}
                      aria-label={dateLongue(iso)}
                      aria-pressed={coloriage.choisi(iso)}
                      {...coloriage.gestes(iso)}
                    />
                  )}
                  {aPoser && peutAller(aPoser, iso, jour) && (
                    <button
                      type="button"
                      className={styles.choix}
                      data-choix={iso}
                      aria-label={dateLongue(iso)}
                      onClick={() => poser(iso)}
                    />
                  )}
                </div>
              )
            })}
          </div>
          <AnimatePresence>
            {i === semaineOuverte && fiche && (
              <div
                key={ouverte?.cle}
                role="row"
                className={styles.trappe}
                style={{ top: s.bande, height: s.hauteur - s.bande }}
              >
                <div role="cell" aria-colspan={7}>
                  {fiche}
                </div>
              </div>
            )}
          </AnimatePresence>
        </div>
      ))}
    </div>
  )
}

function Seance({
  s,
  mode,
  ecriture,
  hauteur,
  quand,
  vers,
  rang,
  semaine,
  colonne,
  eteinte,
  ouverte,
  partie,
  choisie,
  posee,
  fraiche,
  partante,
  revenue,
  inactive,
  gestes,
  main,
  ouvrir,
}: {
  s: Inscrite
  mode: Mode
  ecriture: NonNullable<ReturnType<Disposition['ecritures']['get']>>
  hauteur: number
  quand: string | null
  vers: string
  rang: number
  semaine: number
  colonne: number
  eteinte: boolean
  ouverte: boolean
  partie: boolean
  choisie: boolean
  posee: boolean
  fraiche: boolean
  partante: boolean
  revenue: boolean
  inactive: boolean
  /** Rien, le temps qu'une séance change de jour. */
  gestes: GestesDuMois | null
  main: Props['main']
  ouvrir: Props['ouvrir']
}) {
  const { proche, autour } = useApproche()
  const seance = seanceDe(s)
  const lignes = mode === 'grande' ? ecriture.lignes : [ecriture.serre]
  const avant =
    s.prevue?.prevue_le && s.etat !== 'faite' ? `au lieu du ${dateCourte(s.prevue.prevue_le)}` : ''
  const bouton = (
    <button
      type="button"
      className={styles.seance}
      data-seance
      data-cle={s.cle}
      data-semaine={semaine}
      data-colonne={colonne}
      data-type={s.type}
      data-etat={s.etat}
      data-corps={mode === 'grande' ? ecriture.corps : 'petit'}
      data-eteinte={eteinte || undefined}
      data-partie={partie || undefined}
      data-posee={posee || undefined}
      data-fraiche={fraiche || undefined}
      data-choisie={choisie || undefined}
      data-partante={partante || undefined}
      data-revenue={revenue || undefined}
      tabIndex={inactive ? -1 : undefined}
      style={
        {
          '--h': `${hauteur}px`,
          '--k': ecriture.cran,
          '--rang': Math.min(rang, 12),
          '--mx': `${-((rang * 97) % 260)}px`,
          '--my': `${-((rang * 53) % 220)}px`,
        } as CSSProperties
      }
      aria-label={[s.titre, TYPES_SEANCE[s.type], ETATS[s.etat], quand, avant].filter(Boolean).join(', ')}
      aria-expanded={ouverte}
      aria-keyshortcuts="Delete"
      title={mode === 'grande' ? undefined : s.titre}
      onPointerDown={inactive ? undefined : (e) => main.prendre(e, s.cle)}
      onKeyDown={(e) => {
        if (!gestes || (e.key !== 'Delete' && e.key !== 'Backspace')) return
        e.preventDefault()
        // Ouverte, c'est sa fiche qui pose la question.
        gestes.demander(seance)
      }}
      onClick={() => {
        if (!main.finDeGlisser()) ouvrir(s)
      }}
    >
      {lignes.map((ligne, i) => (
        <span key={i} className={styles.ligne}>
          {i === 0 && (
            <Marque type={s.type} forme={s.etat === 'prevue' ? 'seule' : 'encre'} className={styles.signe} />
          )}
          {ligne}
        </span>
      ))}
      {quand && mode === 'grande' && <span className={styles.quand}>{quand}</span>}
    </button>
  )
  return (
    <div className={styles.porteur} data-vers={vers} {...autour}>
      {bouton}
      {gestes?.enQuestion === s.cle ? (
        <ConfirmerSuppression
          seance={seance}
          className={styles.confirmer}
          supprimer={() => gestes.supprimer(seance)}
          garder={() => gestes.demander(null)}
        />
      ) : (
        proche &&
        gestes &&
        !ouverte &&
        !inactive && (
          <GestesSeance
            seance={seance}
            className={styles.gestes}
            modifier={() => gestes.modifier(seance)}
            deplacer={() => gestes.deplacer(seance)}
            supprimer={() => gestes.demander(seance)}
          />
        )
      )}
    </div>
  )
}

/** Une période : une cote au pied des semaines, son nom écrit une fois. */
function Periode({
  r,
  ouverte,
  inactive,
  ouvrir,
}: {
  r: RubanPose
  ouverte: boolean
  inactive: boolean
  ouvrir: (p: PeriodeColoree) => void
}) {
  const p = r.periode
  const attributs = {
    className: styles.periode,
    'data-couleur': p.couleur,
    'data-vient': !r.commence || undefined,
    'data-suit': !r.finit || undefined,
    style: { '--jours': r.jours, '--piste': r.piste } as CSSProperties,
  }
  const nom = r.nomme && (
    <span className={styles.nomPeriode} data-etroit={r.etroit || undefined}>
      {p.libelle}
    </span>
  )
  // Une période en cours de choix n'est encore rien qu'on puisse ouvrir ; ailleurs, un seul arrêt au clavier.
  if (p.id < 0 || inactive)
    return (
      <span {...attributs} aria-hidden="true">
        {nom}
      </span>
    )
  return (
    <button
      type="button"
      {...attributs}
      data-periode-id={p.id}
      tabIndex={r.nomme ? undefined : -1}
      aria-hidden={r.nomme ? undefined : true}
      aria-label={`${p.libelle}, du ${dateCourte(p.debut)} au ${dateCourte(p.fin)}`}
      aria-expanded={ouverte}
      title={`${p.libelle}\n${dateCourte(p.debut)} – ${dateCourte(p.fin)}`}
      onClick={() => ouvrir(p)}
    >
      {nom}
    </button>
  )
}
