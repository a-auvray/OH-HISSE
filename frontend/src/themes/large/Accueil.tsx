import { useIsPresent } from 'motion/react'
import {
  type CSSProperties,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { Link, useNavigate } from 'react-router'

import { type DonneesBriefing, useBriefing } from '../../accueil/useBriefing'
import { nombre } from '../../commun/format'
import type { IdEspace } from '../../espaces/espaces'
import { SEANCE_DU_JOUR } from '../../espaces/streetlifting/onglets'
import { TYPES_SEANCE } from '../../espaces/streetlifting/types'
import { PlaceDuRappel } from '../../rappels/PlaceDuRappel'
import { useSession } from '../../session/contexte'
import styles from './Accueil.module.css'
import { Amarre } from './accueil/Amarre'
import { type Geste, gestesASouffler, noterGeste, noterVisite } from './accueil/indices'
import { Horloge, Reglette } from './accueil/Journee'
import { type Fenetre, useFenetre } from './accueil/useFenetre'
import { revenir, useMaintenant, useMolette } from './accueil/useJournee'
import { capDuGeste, type Tirage, useTirage } from './accueil/useTirage'
import { preparer, preparerLeCode } from './depart'
import {
  type Cadre,
  HAUTEUR_RANGEES,
  heureLongue,
  jourDeSeance,
  type LigneDeTitre,
  lignesDeSeance,
  lireObjectif,
  objectifEnCours,
  repartir,
  retards,
} from './lecture'
import { lireA, nomDuJour, pourLeMonde } from './marine/temps'
import { HORIZON, monde, PLACES } from './monde/monde'
import { useDecalage, useMonde } from './monde/useMonde'
import { Compteur } from './pieces/Compteur'
import { Plaque } from './pieces/Plaque'
import { surPolice } from './polices'

const FEUX = { vert: 'Vert', rouge: 'Rouge', noir: 'Noir' } as const
const CAP = {
  ArrowUp: 'vie-courante',
  ArrowLeft: 'streetlifting',
  ArrowRight: 'marine',
  ArrowDown: 'objectifs',
} as const
/** Passé ce délai sans données, l'accueil le dit au lieu d'attendre en silence. */
const PATIENCE = 6000

/** Le dernier briefing lu : on revient à l'accueil sur des lettres déjà là, relues aussitôt. */
let souvenir: { pour: number; donnees: DonneesBriefing } | null = null

/**
 * L'accueil du Large : la prochaine séance en grandes lettres posées sur l'horizon, et quatre caps.
 * On y va d'un clic, d'une flèche, ou en attrapant le paysage pour le tirer. La molette fait avancer
 * la journée : le ciel, la marée et le danger suivent la prévision.
 */
export function AccueilLarge() {
  useMonde('accueil')
  const naviguer = useNavigate()
  const { etat } = useSession()
  const moi = etat.statut === 'connecte' ? etat.utilisateur.id : null
  const { donnees: lues, peutSeDeconnecter, seDeconnecter } = useBriefing()
  const [avant] = useState(() => (souvenir && souvenir.pour === moi ? souvenir.donnees : null))
  const donnees = lues ?? avant
  useEffect(() => {
    if (lues && moi !== null) souvenir = { pour: moi, donnees: lues }
  }, [lues, moi])

  const decalage = useDecalage()
  const maintenant = useMaintenant()
  const fenetre = useFenetre()
  const [survolHorloge, setSurvolHorloge] = useState(false)
  const molette = useMolette(decalage, !fenetre.etroit)
  const { tirage, gestes } = useTirage<IdEspace>({
    libre: (e) => {
      const cible = e.target as HTMLElement
      return e.currentTarget.contains(cible) && !cible.closest('button, input, [data-panneau]')
    },
    vers: (axe, sens) => {
      const cap = capDuGeste(axe, sens)
      // Dès que la main dit où elle va, la page d'arrivée se prépare.
      preparer(cap)
      return cap
    },
    partir: (cap) => {
      noterGeste('tirer')
      void naviguer(`/${cap}`)
    },
  })
  // Le code des espaces attend l'accueil, jamais l'inverse.
  const pret = !!donnees
  useEffect(() => (pret ? preparerLeCode() : undefined), [pret])
  /** Faux pendant le voyage de départ : encore à l'écran, la page ne répond plus au clavier ni ne règle la mer. */
  const presente = useIsPresent()

  const mer = donnees?.mer ?? null
  const seance = donnees?.seance
  const type = seance?.bloc ? (seance.type_seance ?? 'force') : null
  const objectif = objectifEnCours(donnees?.objectifs)
  // La même mer que dans Marine : le feu y change à l'heure pile, pas à la demie.
  const meteo = useMemo(() => mer && pourLeMonde(mer), [mer])
  useEffect(() => {
    if (!presente) return
    monde.donnerMeteo(meteo)
    // Le monde lit aussi la météo de lui-même, telle que le serveur la donne : celle-ci doit rester.
    return monde.abonner(() => monde.donnerMeteo(meteo))
  }, [meteo, presente])
  useEffect(() => {
    if (!donnees) return
    monde.donnerSeance(type)
    monde.donnerObjectif(!!objectif)
  }, [donnees, type, objectif])

  useEffect(() => {
    if (!presente) return
    const auClavier = (e: KeyboardEvent) => {
      // Les réglages ouverts gardent leurs touches.
      if (e.defaultPrevented || document.querySelector('[data-panneau], [role="dialog"]')) return
      if (
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        (e.target as HTMLElement).closest?.('input, [role="radiogroup"], [role="dialog"]')
      ) {
        if (e.key === 'Escape') revenir()
        return
      }
      const cap = CAP[e.key as keyof typeof CAP] as IdEspace | undefined
      // En colonne, les flèches haut et bas font défiler la page.
      if (cap && !(fenetre.etroit && (e.key === 'ArrowUp' || e.key === 'ArrowDown'))) {
        e.preventDefault()
        // Une touche tenue ne traverse pas plusieurs pages dans l'élan.
        if (!e.repeat) void naviguer(`/${cap}`)
      } else if (e.key === 'Escape') revenir()
    }
    window.addEventListener('keydown', auClavier)
    return () => window.removeEventListener('keydown', auClavier)
  }, [naviguer, fenetre.etroit, presente])

  const pencher = (espace: IdEspace | null) => () => {
    if (espace) preparer(espace)
    const [x, y] = espace ? PLACES[espace] : [0, 0]
    monde.pencher(x * 0.035, y * 0.045)
  }
  const cap = (espace: IdEspace) => ({
    'data-encre': 'clair',
    'data-vise': tirage?.cap === espace || undefined,
    'data-largue': (tirage?.cap === espace && tirage.force >= 1) || undefined,
    onPointerEnter: pencher(espace),
    onPointerLeave: pencher(null),
  })
  const tard = seance?.a_rattraper ?? []

  return (
    <main
      className={styles.accueil}
      data-accueil
      data-tire={tirage ? '' : undefined}
      style={{ '--force': tirage?.force ?? 0 } as CSSProperties}
      {...gestes}
      onWheel={molette}
      onScroll={(e) => monde.glisserTitre(e.currentTarget.scrollTop)}
    >
      <Reglette
        mer={mer}
        decalage={decalage}
        maintenant={maintenant}
        montree={decalage > 0 || survolHorloge}
      />
      <div className={styles.haut}>
        <div className={styles.enseigne} data-k=".7">
          <p className={styles.marque} data-encre="clair">
            Oh Hisse&nbsp;!
          </p>
          <PlaceDuRappel className={styles.rappel} />
        </div>
        <div className={styles.quand} data-k=".7" data-encre="clair">
          <Horloge decalage={decalage} survoler={setSurvolHorloge} />
          {peutSeDeconnecter && decalage === 0 && (
            <button type="button" className={styles.partir} onClick={seDeconnecter}>
              Se déconnecter
            </button>
          )}
        </div>

        <Recuperation
          donnees={donnees}
          decalage={decalage}
          maintenant={maintenant}
          cap={cap('vie-courante')}
        />
        <Seance donnees={donnees} maintenant={maintenant} fenetre={fenetre} />
      </div>
      {!fenetre.etroit && donnees && <Indices tirage={tirage} decalage={decalage} />}

      <Link
        to="/streetlifting"
        className={`${styles.cap} ${styles.streetlifting}`}
        data-k="1.5"
        {...cap('streetlifting')}
      >
        <Ou fleche="←" lache="Lâche pour accoster" largue={tirage}>
          Streetlifting
        </Ou>
        {donnees && (
          <>
            <b>
              {tard.length > 0 ? (
                <>
                  <span className={styles.retard}>{tard.length}</span> à rattraper
                </>
              ) : seance?.bloc ? (
                `Séance ${seance.bloc.numero} sur ${seance.bloc.total}`
              ) : (
                'Calendrier'
              )}
            </b>
            <span className={styles.detail}>
              {tard.length > 0
                ? retards(tard)
                : seance?.bloc
                  ? `Bloc ${seance.bloc.nom}`
                  : 'Tes séances, faites et à venir'}
            </span>
          </>
        )}
      </Link>

      <Link to="/objectifs" className={`${styles.cap} ${styles.objectif}`} data-k="1.5" {...cap('objectifs')}>
        <Ou fleche="↓" lache="Lâche pour plonger" largue={tirage}>
          Objectifs
        </Ou>
        {donnees && <Objectif objectif={objectif} lus={donnees.objectifsLus} fenetre={fenetre} />}
      </Link>

      <Mer
        mer={mer}
        pret={!!donnees}
        maintenant={maintenant}
        decalage={decalage}
        cap={cap('marine')}
        tirage={tirage}
      />
    </main>
  )
}

type PropsCap = Record<string, unknown>

/** Où mène un cap, et la touche qui y va ; tiré assez loin, il dit qu'il suffit de lâcher. */
function Ou({
  fleche,
  lache,
  largue,
  apres = false,
  children,
}: {
  fleche: string
  lache: string
  largue: Tirage | null
  apres?: boolean
  children: string
}) {
  const touche = <kbd aria-hidden="true">{fleche}</kbd>
  return (
    <span className={styles.ou}>
      {!apres && touche}
      <span>{children}</span>
      {apres && touche}
      {largue && (
        <span className={styles.lache} aria-hidden="true">
          {lache}
        </span>
      )}
    </span>
  )
}

/** La plus grande taille où la séance tient : en hauteur sous le haut de l'écran, en largeur jusqu'à la bouée. */
function useCorps(titre: RefObject<HTMLHeadingElement | null>, cle: string, cadre: Cadre, rangees: number) {
  const { hauteur, largeur, corps: maximum, entre } = cadre
  useLayoutEffect(() => {
    const el = titre.current
    if (!el) return
    const lignes = [...el.querySelectorAll<HTMLElement>('[data-ligne]')]
    const ajuster = () => {
      let corps = Math.min(maximum, (hauteur - entre * rangees) / HAUTEUR_RANGEES(rangees))
      // Une partie du texte ne suit pas le corps : deux passes suffisent à tomber juste.
      for (let i = 0; i < 3; i++) {
        el.style.setProperty('--corps', `${Math.max(20, corps).toFixed(1)}px`)
        const large = Math.max(...lignes.map((l) => l.scrollWidth))
        if (large <= largeur) break
        corps *= (largeur / large) * 0.998
      }
      monde.poserTitre(lignes)
    }
    ajuster()
    return surPolice(ajuster)
  }, [titre, cle, hauteur, largeur, maximum, entre, rangees])
  useEffect(() => () => monde.poserTitre([]), [])
}

function Seance({
  donnees,
  maintenant,
  fenetre,
}: {
  donnees: DonneesBriefing | null
  maintenant: Date
  fenetre: Fenetre
}) {
  const titre = useRef<HTMLHeadingElement>(null)
  const seance = donnees?.seance
  const bloc = seance?.bloc
  const { largeur, hauteur, u, etroit } = fenetre
  const { lignes, cadre } = useMemo(() => {
    const lues: LigneDeTitre[] = bloc
      ? lignesDeSeance(seance?.propositions ?? [], seance?.nom)
      : [{ cle: 'rien', mots: 'Rien de prévu' }]
    // En grand, la charge est à droite des lettres ; en colonne, au-dessus.
    const place: Cadre = etroit
      ? {
          // Une longue séance descend sous l'horizon plutôt que de rapetisser : la page défile.
          hauteur: Math.max(
            (HORIZON - 0.135) * hauteur - 235,
            HAUTEUR_RANGEES(lues.length + 1) * 54 + 33 * (lues.length + 1),
          ),
          largeur: largeur - 40,
          corps: 150,
          entre: 33,
        }
      : {
          hauteur: HORIZON * hauteur - 196 * u,
          largeur: 1350 * u,
          corps: (lues.length === 1 ? 318 : 252) * u,
          entre: 0,
        }
    const lettres = { ...place, largeur: place.largeur * (etroit ? 1 : 0.85) }
    return { lignes: repartir(lues, lettres), cadre: place }
  }, [bloc, seance, etroit, hauteur, largeur, u])
  useCorps(titre, donnees ? lignes.map((l) => l.mots + (l.charge ?? '')).join() : '', cadre, lignes.length)
  if (!donnees) return <Attente />
  if (!seance) return <Attente panne />

  const type = seance?.type_seance ?? 'force'
  return (
    <Link
      to={bloc ? SEANCE_DU_JOUR : '/streetlifting/saisie'}
      className={styles.heros}
      data-k="1.15"
      data-encre="clair"
    >
      <span className={styles.quoi} data-encre="clair">
        {bloc ? (
          <>
            <Plaque type={type}>{TYPES_SEANCE[type]}</Plaque>
            <span>{jourDeSeance(seance?.prevue_le, maintenant)}</span>
          </>
        ) : (
          <span>{seance?.message ?? 'Importe un bloc pour recevoir ta séance du jour.'}</span>
        )}
      </span>
      <h1 className={styles.titre} ref={titre}>
        {lignes.map((l) => (
          <span className={styles.ligne} data-ligne key={l.cle}>
            <b data-mots>{l.mots}</b>
            {l.charge && (
              <span className={styles.charge} data-encre="clair">
                <b>{l.charge}</b>
                {l.effort && <i>{l.effort}</i>}
              </span>
            )}
          </span>
        ))}
      </h1>
    </Link>
  )
}

/**
 * Avant les données : l'horizon seul. Si elles tardent vraiment, ou si les séances n'ont pas pu être lues
 * (`panne`), on le dit et on propose de recommencer.
 */
function Attente({ panne = false }: { panne?: boolean }) {
  const [tard, setTard] = useState(false)
  useEffect(() => {
    const m = setTimeout(() => setTard(true), PATIENCE)
    return () => clearTimeout(m)
  }, [])
  return (
    <div className={styles.attente} data-k="1.15" data-encre="clair" role="status">
      {tard || panne ? (
        <>
          <b>{panne ? 'Tes séances ne répondent pas' : 'Rien reçu pour l’instant'}</b>
          <button type="button" onClick={() => window.location.reload()}>
            Recharger
          </button>
        </>
      ) : (
        <span className="sr-only">Chargement…</span>
      )}
    </div>
  )
}

function Recuperation({
  donnees,
  decalage,
  maintenant,
  cap,
}: {
  donnees: DonneesBriefing | null
  decalage: number
  maintenant: Date
  cap: PropsCap
}) {
  const r = donnees?.vie?.recuperation
  // La fin est un instant fixe : l'heure annoncée ne recule pas quand la page reste ouverte.
  const fin = r?.fin ? new Date(r.fin).getTime() : null
  const jour = fin === null ? '' : nomDuJour(fin, maintenant.getTime())
  const restant = fin === null ? 0 : Math.max(0, (fin - maintenant.getTime()) / 36e5 - decalage)
  const part = !r ? null : restant <= 0 ? 1 : r.total_h ? 1 - restant / r.total_h : r.progression
  return (
    <Link to="/vie-courante" className={`${styles.cap} ${styles.vie}`} data-k=".55" {...cap}>
      <b>
        {part === null ? (
          donnees ? (
            '—'
          ) : (
            ''
          )
        ) : (
          <Compteur
            valeur={part >= 1 ? 100 : Math.min(99, Math.round(part * 100))}
            ecrire={(v) => `${Math.round(v)}\u00a0%`}
          />
        )}
      </b>
      <span className={styles.ou}>
        <span>Vie courante</span> <kbd aria-hidden="true">↑</kbd>
      </span>
      <span className={styles.detail}>
        {part === null
          ? 'Récupération'
          : part >= 1 || fin === null
            ? 'Pleine forme'
            : `Pleine forme ${jour === 'aujourd’hui' ? '' : `${jour} `}à ${heureLongue(fin)}`}
      </span>
    </Link>
  )
}

function Objectif({
  objectif,
  lus,
  fenetre,
}: {
  objectif: ReturnType<typeof objectifEnCours>
  lus: boolean
  fenetre: Fenetre
}) {
  if (!lus)
    return (
      <>
        <b>—</b>
        <span className={styles.detail}>Tes objectifs ne répondent pas.</span>
      </>
    )
  if (!objectif)
    return (
      <>
        <b>Fixe un cap</b>
        <span className={styles.detail}>Un max, une compétition : la lampe s’allumera au fond.</span>
      </>
    )
  const cap = lireObjectif(objectif)
  return (
    <>
      <span className={styles.rang}>
        <b>{cap.jours}</b>
        <span className={styles.but}>{cap.titre}</span>
      </span>
      <span className={styles.detail}>{cap.detail}</span>
      {!fenetre.etroit && <Amarre cap={cap} fenetre={fenetre} />}
      {cap.niveau && (
        <span className="sr-only">
          Niveau estimé {cap.niveau} pour une cible de {cap.cible}
        </span>
      )}
    </>
  )
}

function Mer({
  mer,
  pret,
  maintenant,
  decalage,
  cap,
  tirage,
}: {
  mer: DonneesBriefing['mer']
  pret: boolean
  maintenant: Date
  decalage: number
  cap: PropsCap
  tirage: Tirage | null
}) {
  const instant = maintenant.getTime() + decalage * 36e5
  // Plus tard, on lit la prévision comme Marine, à la minute près : `maintenant` a jusqu'à 20 s de retard.
  const prevue = decalage > 0 && mer?.heures.length ? lireA(mer, [], Math.round(instant / 6e4) * 6e4) : null
  const vent = decalage === 0 ? mer?.maintenant.vent_kmh : prevue?.vent
  const eau = decalage === 0 ? mer?.maintenant.eau_c : prevue?.eau
  const niveau = (decalage === 0 ? mer?.danger.niveau : prevue?.danger) ?? null
  const raison = decalage === 0 ? mer?.danger.raisons[0]?.texte : null
  const etale = mer?.marees.find((x) => new Date(x.instant).getTime() > instant)
  return (
    <Link to="/marine" className={`${styles.cap} ${styles.marine}`} data-k="1.5" {...cap}>
      <Ou fleche="→" lache="Lâche pour prendre le large" largue={tirage} apres>
        Marine
      </Ou>
      {pret && (
        <>
          <b className={styles.danger}>
            <span className={styles.feu} data-niveau={niveau ?? 'inconnu'} />
            <span className={styles.bascule} key={niveau}>
              {niveau ? FEUX[niveau] : 'Pas de météo'}
            </span>
          </b>
          <span className={styles.detail}>
            {mer && niveau ? (
              <>
                {raison && `${raison}. `}
                Vent {vent == null ? 'inconnu' : `${Math.round(vent)}\u00a0km/h`}
                {eau != null && `, eau ${nombre(Math.round(eau * 10) / 10)}\u00a0°C`}
                {etale && (
                  <>
                    <br />
                    {etale.type === 'PM' ? 'Pleine mer' : 'Basse mer'} à{' '}
                    {heureLongue(new Date(etale.instant))}
                    {etale.coefficient ? `, coefficient ${etale.coefficient}` : ''}
                  </>
                )}
              </>
            ) : (
              'Les conditions de mer sont indisponibles pour l’instant.'
            )}
          </span>
        </>
      )}
    </Link>
  )
}

/** Soufflé les premières fois, puis plus jamais : les deux gestes qui ne se devinent pas. */
function Indices({ tirage, decalage }: { tirage: Tirage | null; decalage: number }) {
  const [montres] = useState(gestesASouffler)
  const [faits, setFaits] = useState<readonly Geste[]>([])
  const [fini, setFini] = useState(false)
  useEffect(() => {
    if (montres.length === 0) return
    noterVisite()
    const m = setTimeout(() => setFini(true), 14_000)
    return () => clearTimeout(m)
  }, [montres])
  const nouveau = decalage > 0 ? 'molette' : tirage ? 'tirer' : null
  if (nouveau && !faits.includes(nouveau)) setFaits([...faits, nouveau])
  if (montres.length === 0) return null
  const etat = (g: Geste) => (fini || faits.includes(g) ? 'fait' : undefined)
  return (
    <p className={styles.indices} data-k=".7" data-encre="clair">
      {montres.includes('molette') && (
        <span data-etat={etat('molette')}>
          <i className={styles.gesteMolette} aria-hidden="true" />
          La molette fait défiler le jour
        </span>
      )}
      {montres.includes('tirer') && (
        <span data-etat={etat('tirer')}>
          <i className={styles.gesteTirer} aria-hidden="true" />
          Attrape le paysage et tire
        </span>
      )}
    </p>
  )
}
