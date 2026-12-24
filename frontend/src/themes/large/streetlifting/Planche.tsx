import {
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'

import type { ObjectifLu, PeriodeColoree } from '../../../api/types'
import { charge, dateCourte, nombre } from '../../../commun/format'
import type { Bande } from '../../../espaces/streetlifting/periodes'
import { CordeVive } from './CordeVive'
import styles from './Planche.module.css'
import {
  type Boite,
  type Cadre,
  etiqueterDates,
  etiqueterValeurs,
  type Repere,
  tailleTexte,
  tracer,
} from './reperes'

/** La place disponible, suivie à chaque redimensionnement, et la taille d'un pixel de la maquette. */
function useCadre() {
  const ref = useRef<HTMLDivElement>(null)
  const [cadre, setCadre] = useState<Cadre>({ largeur: 0, hauteur: 0, u: 1 })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const mesurer = () => {
      const { width, height } = el.getBoundingClientRect()
      const largeur = Math.round(el.offsetWidth || width)
      const hauteur = Math.round(el.offsetHeight || height)
      const u = Math.min(window.innerWidth / 1920, window.innerHeight / 940)
      setCadre((c) =>
        c.largeur === largeur && c.hauteur === hauteur && c.u === u ? c : { largeur, hauteur, u },
      )
    }
    mesurer()
    const observateur = new ResizeObserver(mesurer)
    observateur.observe(el)
    return () => observateur.disconnect()
  }, [])
  return [ref, cadre] as const
}

interface Props {
  /** Change quand on regarde autre chose : les étiquettes et les barres reviennent alors. */
  cle: string
  reperes: readonly Repere[]
  lu: Repere | undefined
  epingle: boolean
  barres: boolean
  objectif: ObjectifLu | null
  externe: boolean
  bandes: readonly Bande[]
  periodes: readonly PeriodeColoree[]
  /** L'unité, écrite une fois sur la graduation du haut. */
  unite: string
  libelle: string
  /** La lecture en toutes lettres, pour le lecteur d'écran. */
  texteLu: string
  survoler: (cle: string | null) => void
  epingler: (cle: string | null) => void
}

/**
 * La planche : la mesure est une corde peinte sur la coque, un total une rangée de charges hissées depuis
 * zéro. Le fil à plomb se cale sur la séance la plus proche de la souris, du doigt ou des flèches.
 */
export function Planche(props: Props) {
  const { cle, reperes, lu, epingle, barres, objectif, externe, bandes, periodes, unite, libelle, texteLu } =
    props
  const [ref, cadre] = useCadre()
  const { largeur, hauteur, u } = cadre
  const conseilKg = objectif?.revision?.cible_kg ?? null
  const prete = largeur > 0 && hauteur > 0

  const trace = useMemo(
    () => (prete ? tracer({ reperes, cadre, barres, conseilKg, bandes, periodes }) : null),
    [prete, reperes, cadre, barres, conseilKg, bandes, periodes],
  )
  const corps = Math.max(21, 36 * u)
  const petit = tailleTexte(u)
  const textes = useMemo(() => {
    if (!trace) return null
    const but = trace.marques.find((m) => m.genre === 'objectif')
    // Le cap et l'objectif conseillé sont nommés en premier : le reste s'écarte.
    const caps = but
      ? placerCaps(
          but.y!,
          trace.conseil?.y ?? null,
          trace.marques.findLast((m) => m.genre === 'point')?.y ?? 0,
          petit,
          u,
        )
      : null
    const large = petit * 0.56
    const obstacles: Boite[] = caps
      ? [
          { x: but!.x - 20 * u - 18 * large, y: caps.but - petit, l: 18 * large + 34 * u, h: petit * 1.2 },
          ...(caps.conseil === null
            ? []
            : [
                {
                  x: but!.x - 20 * u - 26 * large,
                  y: caps.conseil - petit,
                  l: 26 * large + 34 * u,
                  h: petit * 1.2,
                },
              ]),
        ]
      : []
    return {
      but,
      caps,
      valeurs: etiqueterValeurs(trace, corps, obstacles, barres),
      dates: etiqueterDates(trace, petit, largeur),
    }
  }, [trace, corps, petit, barres, largeur, u])

  const rang = reperes.findIndex((r) => r.cle === lu?.cle)
  const marque = trace?.marques[rang]

  const viser = (e: PointerEvent) => {
    if (!trace) return null
    const x = e.clientX - e.currentTarget.getBoundingClientRect().left
    return trace.marques.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a)).cle
  }
  const auClavier = (e: KeyboardEvent) => {
    const pas = { ArrowLeft: rang - 1, ArrowDown: rang - 1, ArrowRight: rang + 1, ArrowUp: rang + 1 } as const
    const vers = e.key === 'Home' ? 0 : e.key === 'End' ? reperes.length - 1 : pas[e.key as keyof typeof pas]
    if (e.key === 'Escape' && epingle) {
      e.preventDefault()
      props.survoler(null)
      props.epingler(null)
      return
    }
    if (vers === undefined) return
    // Les flèches lisent la courbe ; sans cela, elles ramèneraient à l'accueil.
    e.preventDefault()
    const r = reperes[Math.min(reperes.length - 1, Math.max(0, vers))]
    props.survoler(null)
    if (r) props.epingler(r.cle)
  }

  const points = trace?.marques.filter((m) => m.genre === 'point') ?? []
  const valeurs = points.map((p) => p.valeur ?? 0)
  const dernier = points.at(-1)
  const { but, caps } = textes ?? {}
  const kgDe = (v: number) => charge(v, externe).replace('+', '')

  return (
    <div
      className={styles.planche}
      ref={ref}
      data-nommees={trace?.noms ? true : undefined}
      style={{ ['--petit' as string]: `${petit}px`, ['--corps' as string]: `${corps}px` } as CSSProperties}
    >
      {trace && textes && (
        <>
          {marque && (
            <div
              className={styles.suivi}
              style={{ transform: `translateX(${marque.x}px)` }}
              data-epingle={epingle || undefined}
              aria-hidden="true"
            >
              <i className={styles.fil} style={{ height: trace.bas }} />
              <svg className={styles.masse} viewBox="0 0 20 30" style={{ top: trace.bas - 4 }}>
                <path d="M10 30 3 13a7.4 7.4 0 0 1 2.4-8L8 3V0h4v3l2.6 2A7.4 7.4 0 0 1 17 13Z" />
              </svg>
              <b
                style={{
                  top: trace.bas + Math.max(24, 30 * u),
                  translate: `${Math.min(0, largeur - marque.x - petit * 2.2) + Math.max(0, petit * 2.2 - marque.x)}px 0`,
                }}
              >
                {dateCourte(marque.date)}
              </b>
            </div>
          )}

          <svg
            width={largeur}
            height={hauteur}
            role="img"
            aria-label={
              points.length
                ? `${libelle}, de ${nombre(Math.min(...valeurs))} à ${nombre(Math.max(...valeurs))} ${unite}, ${points.length} ${points.length > 1 ? 'mesures' : 'mesure'}`
                : `${libelle}, aucune mesure`
            }
          >
            <defs>
              <linearGradient id="fondu-p" x1="0" y1="0" x2="0" y2="1">
                <stop stopColor="#fff" />
                <stop offset="1" stopColor="#fff" stopOpacity="0.35" />
              </linearGradient>
              <mask id="fondu" maskUnits="userSpaceOnUse" x="0" y="0" width={largeur} height={hauteur}>
                <rect width={largeur} height={trace.bas} fill="url(#fondu-p)" />
              </mask>
              <pattern
                id="en-cours"
                width="9"
                height="9"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(45)"
              >
                <rect width="9" height="9" fill="#f6ead0" fillOpacity="0.3" />
                <rect width="4.5" height="9" fill="#f6ead0" />
              </pattern>
            </defs>

            <g key={`fond-${cle}`} className={styles.fond}>
              <g mask="url(#fondu)">
                {trace.bandes.map((b) => (
                  <rect
                    key={b.id}
                    data-periode={b.couleur}
                    className={styles.bande}
                    x={b.x}
                    width={b.largeur}
                    y={trace.haut - petit * 0.6}
                    height={trace.bas - trace.haut + petit * 0.6}
                  />
                ))}
              </g>
              {(trace.noms ?? []).map((n) => (
                <text
                  key={n.id}
                  data-periode={n.couleur}
                  className={styles.nomBande}
                  x={n.x + 2}
                  y={trace.haut - petit * (1.1 + 1.3 * n.rang)}
                >
                  {n.texte}
                </text>
              ))}
              {trace.graduees.map((g, i) => (
                <g key={g.valeur}>
                  <line x1={0} x2={largeur} y1={g.y} y2={g.y} className={styles.grille} />
                  <text x={largeur} y={g.y - petit * 0.45} textAnchor="end" className={styles.graduation}>
                    {nombre(g.valeur)}
                    {i === trace.graduees.length - 1 && unite ? ` ${unite}` : ''}
                  </text>
                </g>
              ))}
              {trace.marques.map((m) => (
                <line
                  key={m.cle}
                  x1={m.x}
                  x2={m.x}
                  y1={trace.bas + (barres ? trace.epaisseur + 3 : 6)}
                  y2={trace.bas + (barres ? trace.epaisseur + 3 : 6) + 9 * u}
                  className={styles.cran}
                />
              ))}
              {trace.coupure !== null && (
                <path
                  d={`M${trace.coupure - 8} ${trace.bas + 16}l6 -14M${trace.coupure + 2} ${trace.bas + 16}l6 -14`}
                  className={styles.cran}
                />
              )}
            </g>

            {but && caps && dernier?.y != null && (
              <g key={`cap-${cle}`} className={styles.cap}>
                <line x1={dernier.x} y1={dernier.y} x2={but.x} y2={but.y!} data-voulu />
                <circle cx={but.x} cy={but.y!} r={Math.max(6, 9 * u)} data-voulu />
                <text x={but.x - 20 * u} y={caps.but} textAnchor="end" data-voulu>
                  Objectif {kgDe(but.valeur!)}
                </text>
                {trace.conseil && conseilKg !== null && caps.conseil !== null && (
                  <>
                    <line x1={dernier.x} y1={dernier.y} x2={trace.conseil.x} y2={trace.conseil.y} />
                    <circle cx={trace.conseil.x} cy={trace.conseil.y} r={Math.max(4.5, 6.5 * u)} />
                    <text x={but.x - 20 * u} y={caps.conseil} textAnchor="end">
                      Objectif conseillé {kgDe(conseilKg)}
                    </text>
                  </>
                )}
              </g>
            )}

            {barres && (
              <g key={`barres-${cle}`}>
                {points.map((p, i) => (
                  <g
                    key={p.cle}
                    className={styles.charge}
                    style={{ animationDelay: `${Math.round((i / points.length) * 260)}ms` }}
                  >
                    <rect
                      x={p.x - trace.barre / 2 + 7 * u}
                      y={p.y!}
                      width={trace.barre}
                      height={Math.max(0, trace.bas - p.y!)}
                      className={styles.ombre}
                    />
                    <rect
                      x={p.x - trace.barre / 2}
                      y={p.y!}
                      width={trace.barre}
                      height={Math.max(0, trace.bas - p.y!)}
                      rx={Math.min(4, trace.barre / 5)}
                      className={styles.barre}
                      data-en-cours={p.point?.enCours || undefined}
                    />
                  </g>
                ))}
              </g>
            )}

            <CordeVive trace={trace.corde} epaisseur={trace.epaisseur} taille={`${largeur}x${hauteur}`} />

            <g key={`noeuds-${cle}`} className={styles.noeuds}>
              {!barres &&
                points.map((p) => (
                  <circle
                    key={p.cle}
                    cx={p.x}
                    cy={p.y!}
                    r={trace.anneau}
                    strokeWidth={Math.max(1.8, trace.anneau * 0.3)}
                  />
                ))}
              {textes.valeurs.map((v) => (
                <text key={v.cle} x={v.x} y={v.y} textAnchor="middle" className={styles.valeur}>
                  {v.texte}
                </text>
              ))}
            </g>
          </svg>

          <div
            className={styles.dates}
            key={`dates-${cle}`}
            style={{ top: trace.bas + Math.max(24, 30 * u) }}
            aria-hidden="true"
          >
            {textes.dates.map((d) => {
              const cache = marque && d.cle !== marque.cle && Math.abs(d.x - marque.x) < petit * 4.2
              return (
                <span
                  key={d.cle}
                  style={{ left: d.x }}
                  data-cache={cache || d.cle === marque?.cle || undefined}
                >
                  {d.texte}
                </span>
              )
            })}
          </div>

          {/* L'œil du plomb passe devant la corde, son fil derrière. */}
          {marque && (
            <div
              className={styles.suivi}
              style={{ transform: `translateX(${marque.x}px)` }}
              aria-hidden="true"
            >
              <i
                className={styles.oeil}
                data-cap={marque.genre === 'objectif' || undefined}
                style={{
                  transform: `translateY(${marque.y ?? trace.bas}px)`,
                  opacity: marque.y === null || barres ? 0 : 1,
                  ['--r' as string]: `${trace.anneau + Math.max(2, 2 * u)}px`,
                }}
              />
            </div>
          )}

          {reperes.length > 0 && (
            <div
              className={styles.prise}
              role="slider"
              tabIndex={0}
              aria-label="Séance lue sur la courbe"
              aria-valuemin={1}
              aria-valuemax={reperes.length}
              aria-valuenow={rang + 1}
              aria-valuetext={texteLu}
              onPointerMove={(e) => props.survoler(viser(e))}
              onPointerLeave={() => props.survoler(null)}
              onClick={(e) => {
                const vise = viser(e as unknown as PointerEvent)
                props.epingler(epingle && vise === lu?.cle ? null : vise)
              }}
              onKeyDown={auClavier}
            />
          )}
        </>
      )}
    </div>
  )
}

/** Où écrire les deux caps pour que leurs noms ne se touchent pas et ne traversent pas leur ligne. */
function placerCaps(but: number, conseil: number | null, depart: number, petit: number, u: number) {
  const ecart = Math.max(12, 16 * u)
  // La ligne monte vers le cap : on écrit au-dessus. Elle descend : en dessous.
  const cote = (y: number) => (y <= depart ? y - ecart : y + ecart + petit * 0.8)
  let yBut = cote(but)
  if (conseil === null) return { but: yBut, conseil: null }
  let yConseil = cote(conseil)
  if (Math.abs(yBut - yConseil) < petit * 1.5) {
    if (but <= conseil) {
      yBut = but - ecart
      yConseil = conseil + ecart + petit * 0.8
    } else {
      yBut = but + ecart + petit * 0.8
      yConseil = conseil - ecart
    }
  }
  return { but: yBut, conseil: yConseil }
}
