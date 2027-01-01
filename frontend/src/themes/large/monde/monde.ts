import type { Conditions } from '../../../api/types'
import type { IdEspace } from '../../../espaces/espaces'
import type { Ciel } from '../../ambiances'
import { lirePreferences } from '../../preferences'
import type { NiveauAnimation } from '../../types'
import { phaseDeLaLune } from './astres'
import { attendrePlanche, passage } from './coque'
import type { Genre } from './dessins'
import { AU_PLUS_FORT, FIGEE, type Foudre, Orage, SANS_FOUDRE } from './foudre'
import { BOUEE, eauALEcran, gerbeA, type Houle, houleA, LAMES, NAVIRE, TITRE } from './houle'
import {
  borne,
  cielSimple,
  type Couleur,
  enCss,
  hexa,
  hisse,
  lisse,
  type Instant,
  type Lumiere,
  lumiere,
  lumiereDeTempete,
  mix,
  momentDuJour,
  pasDeRessort,
  type Ressort,
  sorti,
  type Temps,
  tempsQuIlFait,
  ternir,
} from './lumiere'
import { Ombres, OMBRES_MAX, rangees, type Zone } from './ombres'
import { AU_REPOS, Main, type Milieu } from './main'
import { type Carte, type Etat, Peintre, type Quatre } from './peintre'

/*
 * Le monde du Large : une côte vivante, peinte à l'heure et à la météo
 * réelles, que l'appli traverse. Un seul exemplaire pour toute l'appli : les
 * pages changent, le monde reste. React lui dit où aller ; il fait le voyage.
 */

export type Lieu = 'accueil' | IdEspace

/** Où est chaque lieu : x vers la droite, y vers le haut. C'est la croix de l'accueil. */
export const PLACES: Readonly<Record<Lieu, readonly [number, number]>> = {
  accueil: [0, 0],
  streetlifting: [-1, 0],
  'vie-courante': [0, 1],
  marine: [1, 0],
  objectifs: [0, -1],
}

/** Où regarde la caméra dans un lieu : une place le long de la coque, et l'épaisseur du voile de nuit. */
export interface Cadrage {
  /** Position de la coque du navire à l'écran (Streetlifting seulement). */
  coque?: readonly [number, number]
  /** 0 : le monde à nu ; 1 : presque effacé, pour une page dense. */
  voile?: number
  /** Une page du soir : la lune sous le voile (place en fractions de la fenêtre, rayon en hauteurs, éclat). */
  lune?: readonly [number, number, number, number]
}
const COQUE_PLEINE = [1.75, -0.6] as const

interface SceneMontee {
  el: HTMLElement
  lieu: Lieu
  plans: HTMLElement[]
  net: boolean
  visible: boolean
  arrivee: (() => void) | null
}

/** Luminances de l'encre claire (voile) et de l'encre sombre. */
const CLAIR = 0.888
const SOMBRE = 0.0062
const COULEUR_DANGER: Record<'vert' | 'rouge' | 'noir' | 'inconnu', Couleur> = {
  vert: [0.05, 0.95, 0.38],
  rouge: [1, 0.07, 0.03],
  noir: [0.55, 0.5, 0.75],
  inconnu: [0.9, 0.86, 0.7],
}
/** Le pavillon du grand mât : la couleur de la prochaine séance (celles de large.css). */
const PAVILLONS: Readonly<Record<string, Couleur>> = {
  force: hexa('#ff705a'),
  volume: hexa('#62a8ff'),
  poids_de_corps: hexa('#45cf93'),
  test: hexa('#bca2ff'),
}
/** L'objectif, une lampe sous la surface. */
export const LAMPE = { x: 0.36, y: -0.23 }
/** La même lampe vue de l'accueil, en unités du thème : à droite du milieu, au-dessus du bord bas. */
export const PLOMB = { x: 300, y: 24 }
const HEURE = 36e5
/** L'horizon sur l'accueil, en fraction de la hauteur de l'écran. */
export const HORIZON = 0.6209
/** Durée de l'entrée en scène : l'horizon s'ouvre, les lettres sortent de l'eau. */
const ENTREE = 2500
/** Au repos, l'encre se vérifie de temps en temps : les nuages avancent. */
const ENCRE_REPOS = 4000

/** De quoi peindre une vue : là où est la caméra, ou là où elle va. */
/** Ce que le filtre retire de lumière en haut, en bas et au milieu, de 0 à 1. */
type Filtre = [number, number, number]
const FILTRES_BAS: Filtre[] = Array.from({ length: 17 }, (_, i) => [0, i * 0.05, 0])
/** Du plus léger au plus fort. Le haut n'est jamais plus clair que le milieu : un dégradé, pas une bande. */
const FILTRES_CIEL: Filtre[] = Array.from({ length: 9 * 8 }, (_, i): Filtre => {
  return [(i % 9) * 0.1, 0, Math.floor(i / 9) * 0.1]
})
  .filter(([haut, , milieu]) => haut >= milieu)
  .sort((a, b) => a[0] + a[2] * 1.5 - b[0] - b[2] * 1.5)
/** L'accueil s'empile et défile (mêmes bornes que dans Accueil.module.css). */
const enColonne = () => window.innerWidth < 900 || window.innerHeight < 520
/**
 * Les ciels au choix. Seul le décor change : `prevision`, `maree`, `instant` et tout ce que lisent les pages restent
 * vrais. `heure` : un moment du jour de référence (lumiere.ts), quand le ciel choisi n'est pas celui de maintenant.
 */
interface Decor {
  heure?: number
  temps: Temps
  /** Part de nuages (0 à 1), vagues en mètres. */
  nuages: number
  vagues: number
}
const SEC: Temps = { pluie: 0, neige: 0, brume: 0, orage: 0 }
const DECORS: Readonly<Record<Exclude<Ciel, 'direct'>, Decor>> = {
  beau: { temps: SEC, nuages: 0.12, vagues: 0.35 },
  // Le couchant du 27 décembre à 16 h 50, tel qu'il est peint en direct : même heure, mêmes nuages, même mer.
  coucher: { heure: 16.85, temps: SEC, nuages: 0.78, vagues: 0.6 },
  tempete: { temps: { ...SEC, pluie: 1 }, nuages: 1, vagues: 2.2 },
  nuit: { heure: 23.2, temps: SEC, nuages: 0.04, vagues: 0.3 },
  brume: { heure: 9.35, temps: { ...SEC, brume: 0.72 }, nuages: 0.3, vagues: 0.12 },
}
const genreDe = (ciel: Ciel): Genre => (ciel === 'tempete' ? 'tempete' : 'calme')
/** Le temps que met un ciel à en remplacer un autre, en secondes. */
const CHANGEMENT = { cinema: 1.1, sobre: 0.35, immobile: 0 } as const
/** Animations coupées, la mer s'arrête à cet instant de l'horloge : une lame se lève à droite du navire. */
const INSTANT_FIGE = 63

/** Vrai si un élément porte lui-même des mots, et pas seulement ses enfants. */
const ecrit = (el: Element): boolean =>
  [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && !!n.nodeValue?.trim())

/** Contraste de l'encre claire, puis de l'encre sombre. */
type Paire = [number, number]

interface Vue {
  x: number
  y: number
  kx: number
  ky: number
  voile: number
  decalage: number
  roulis: number
  ouverture: number
  /** Secondes depuis le début de l'entrée en scène ; Infinity quand elle est finie. */
  entree: number
  filtre: Filtre
  temps: Temps
  eclair: number
  ciel: Ciel
  foudre: Foudre
  /** La lampe telle qu'elle sera, quand on mesure la scène avant de la montrer. */
  lampe?: number
}

class Monde {
  private peintre: Peintre | null = null
  private animation: NiveauAnimation = 'cinema'
  private lieu: Lieu = 'accueil'
  /** Le ciel choisi, celui qu'on essaie dans les réglages, celui qu'on voit, et le précédent tant qu'il s'efface. */
  private ciel: Ciel = 'direct'
  private essai: Ciel | null = null
  private cielVu: Ciel = 'direct'
  private cielAvant: Ciel | null = null
  private apparu = 1
  private orage = new Orage()
  private foudre: Foudre = SANS_FOUDRE
  private x: Ressort = { x: 0, v: 0 }
  private y: Ressort = { x: 0, v: 0 }
  private kx: Ressort = { x: COQUE_PLEINE[0], v: 0 }
  private ky: Ressort = { x: COQUE_PLEINE[1], v: 0 }
  private v: Ressort = { x: 0, v: 0 }
  private cadrage: Required<Omit<Cadrage, 'lune'>> = { coque: COQUE_PLEINE, voile: 0 }
  /** La lune des pages du soir, et combien leur nuit est tombée. */
  private lune: NonNullable<Cadrage['lune']> | null = null
  private luneVue: NonNullable<Cadrage['lune']> = [0.7, 0.35, 0.07, 0]
  private soir = 0
  /** La caméra penche déjà vers le cap survolé, ou suit la main qui tire. */
  private penche: [number, number] = [0, 0]
  private scenes = new Set<SceneMontee>()
  private meteo: Conditions | null = null
  /** Décalage choisi par l'utilisateur, en heures : 0 = maintenant. */
  private decalage = 0
  private decalageVu = 0
  private abonnes = new Set<() => void>()
  private lent = false
  private parImage = new Set<(instant: number, decalage: number) => void>()
  private horloge = Math.random() * 200 + 20
  private image = 0
  private derniere = 0
  private dessinee = 0
  private actifJusqua = 0
  private dernierGeste = 0
  private durees: number[] = []
  private aEncrer = true
  /** Le dernier cadrage demandé par chaque lieu. */
  private cadrages = new Map<Lieu, Cadrage>()
  /** Le lieu de la page demandée, dès qu'elle est montée. */
  private presente: Lieu | null = null
  private encree = 0
  private filtre: Filtre = [0, 0, 0]
  private filtreVoulu: Filtre = [0, 0, 0]
  private readonly ombres = new Ombres()
  private presence = 0
  /** Le début de l'entrée en scène ; 0 une fois jouée. */
  private naissance = 0
  /** Le moment où les lettres commencent à monter : au plus tôt avec l'horizon, au plus tard quand elles arrivent. */
  private leve = 0
  private arrive = false
  /** La main tient le paysage : la caméra la suit de près. */
  private main: [number, number] | null = null
  /** En route vers Streetlifting, la page attend que le nom du navire soit passé ; tenue par la main, elle reste. */
  private attente = 0
  private rebond = false
  private glisse = 0
  private tempsVu: Temps = { pluie: 0, neige: 0, brume: 0, orage: 0 }
  private eclair = 0
  private prochainEclair = 0
  private pavillon: Quatre = [0, 0, 0, 0]
  private lampe = 0
  private lampeVue = 0
  private heros: { l: number; b: number; w: number; h: number; cx: number; cy: number } | null = null
  /** Le mot posé sur l'eau (la dernière ligne du titre), sa place au repos, et combien il trempe. */
  private pied: { el: HTMLElement; gauche: number; haut: number; large: number } | null = null
  private trempe = 0
  private lignes: HTMLElement[] = []
  private encreHeros: Couleur = [0.93, 0.9, 0.82]
  private encreVoulue: Couleur = [0.93, 0.9, 0.82]
  /** Ce que la main fait au monde, et la dernière vue peinte : c'est elle que la main touche. */
  private doigts = new Main()
  private peinte: Etat | null = null
  private appui: [number, number] | null = null
  /** Ce qui pend dans la page, là où est la lampe du monde : il se balance avec elle. */
  private balanciers: HTMLElement[] = []

  // ---------- vie ----------

  /** Pose le monde derrière l'appli. Sans effet s'il y est déjà. */
  installer(animation: NiveauAnimation): void {
    this.regler(animation)
    if (this.peintre) return
    const racine = document.documentElement
    const peintre = new Peintre(
      this.quandPret,
      () => delete racine.dataset.mondePeint,
      () => this.preparer(),
    )
    this.peintre = peintre
    this.ciel = this.cielVu = lirePreferences().ciel
    this.cielAvant = this.essai = null
    this.apparu = 1
    document.body.prepend(peintre.toile)
    if (!peintre.ouvrir()) peintre.toile.hidden = true
    // Juste après : la page aura dit dans quel lieu on arrive, et c'est lui qu'on dessine d'abord.
    queueMicrotask(this.preparer)
    this.arrive = false
    if (animation === 'cinema') {
      this.naissance = performance.now()
      racine.dataset.naissance = ''
    }
    window.addEventListener('resize', this.redimensionner)
    window.addEventListener('pointermove', this.toucher, { passive: true })
    window.addEventListener('pointerdown', this.appuyer, { passive: true })
    window.addEventListener('pointerup', this.relever, { passive: true })
    window.addEventListener('pointercancel', this.annuler, { passive: true })
    document.addEventListener('visibilitychange', this.changerVisibilite)
    void document.fonts?.ready.then(() => this.redimensionner())
    this.poserCiel()
    this.reveiller()
  }

  /** Le nom et les tirants d'eau, dès que la police est là. */
  private pochoirs(): void {
    void attendrePlanche().then((toile) => {
      if (toile) this.peintre?.peindreCoque(toile)
      this.reveiller()
    })
  }

  /** Un dessin de plus est prêt. Le premier prend la place du ciel en dégradé, en fondu ; les autres se relaient. */
  private quandPret = (premier: boolean) => {
    if (premier) {
      this.refleter()
      this.pochoirs()
    }
    this.changerDeCiel()
    this.peindre()
    if (this.peintre?.sait(genreDe(this.cielVu))) document.documentElement.dataset.mondePeint = ''
    this.aEncrer = true
    this.reveiller()
  }

  /** Demande à la carte graphique le dessin du ciel voulu, en commençant par le lieu où l'on est. */
  private preparer = (genre: Genre = genreDe(this.essai ?? this.ciel)) => {
    const { L } = this.lumiereA({ decalage: 0, temps: SEC, ciel: this.essai ?? this.ciel, y: 0 })
    void this.peintre?.preparer(genre, this.lieu, L.lune)
  }

  // ---------- le ciel au choix ----------

  /** Le ciel du décor (réglages). Les données, elles, restent celles d'Ouistreham. */
  choisirCiel(ciel: Ciel): void {
    if (ciel === this.ciel) return
    this.ciel = ciel
    this.changerDeCiel()
  }

  /** Montre un ciel le temps de l'essayer ; null : revient à celui qui est choisi. */
  essayerCiel(ciel: Ciel | null): void {
    this.essai = ciel
    this.changerDeCiel()
  }

  /** On va peut-être choisir la tempête (les réglages s'ouvrent) : son dessin se prépare déjà. */
  preparerLesCiels(): void {
    if (!this.peintre?.pret) return
    this.preparer('calme')
    this.preparer('tempete')
  }

  /** Les couleurs du vrai ciel, maintenant, en un dégradé : la vue de « En direct » dans les réglages. */
  degradeDuDehors(): string {
    const { L } = this.lumiereA({ decalage: 0, temps: this.tempsA(Date.now()), ciel: 'direct', y: 0 })
    const arrets = cielSimple(L, HORIZON).map((c) => `${enCss(c.couleur)} ${(c.y * 100).toFixed(1)}%`)
    return `linear-gradient(${arrets.join(', ')})`
  }

  /** Passe au ciel voulu dès que son dessin est prêt ; d'ici là, celui qu'on voit reste. */
  private changerDeCiel(): void {
    const voulu = this.essai ?? this.ciel
    if (voulu === this.cielVu) return
    const { peintre } = this
    if (peintre?.pret && !peintre.sait(genreDe(voulu))) {
      this.preparer()
      return
    }
    // Revenir sur ses pas au milieu du fondu : il repart d'où il en est.
    const retour = voulu === this.cielAvant
    this.apparu = !peintre?.pret || this.fige ? 1 : retour ? 1 - this.apparu : 0
    this.cielAvant = this.apparu < 1 ? this.cielVu : null
    this.cielVu = voulu
    if (genreDe(voulu) === 'tempete') this.orage.oublier()
    this.aEncrer = true
    this.poserCiel()
    this.prevenir()
    this.reveiller()
  }

  liberer(): void {
    cancelAnimationFrame(this.image)
    this.image = 0
    window.removeEventListener('resize', this.redimensionner)
    window.removeEventListener('pointermove', this.toucher)
    window.removeEventListener('pointerdown', this.appuyer)
    window.removeEventListener('pointerup', this.relever)
    window.removeEventListener('pointercancel', this.annuler)
    this.doigts.oublier()
    this.balancer()
    this.peinte = null
    document.removeEventListener('visibilitychange', this.changerVisibilite)
    this.peintre?.fermer()
    this.peintre = null
    this.heros = null
    this.secher()
    this.naissance = 0
    this.leve = 0
    this.main = null
    this.decalage = 0
    this.decalageVu = 0
    this.derniere = 0
    this.dessinee = 0
    const racine = document.documentElement
    for (const cle of ['mondePeint', 'naissance', 'voyage', 'jour']) delete racine.dataset[cle]
    for (const p of ['haut', 'milieu', 'horizon', 'mer', 'large', 'fond'])
      racine.style.removeProperty(`--ciel-${p}`)
  }

  regler(animation: NiveauAnimation): void {
    if (animation === this.animation) return
    this.animation = animation
    if (this.fige) {
      this.doigts.oublier()
      this.balancer()
    }
    this.reveiller()
  }

  private get fige(): boolean {
    return this.animation === 'immobile'
  }

  // ---------- voyage ----------

  /** Met le cap sur un lieu. Le trajet part d'où l'on est, même au milieu d'un autre. */
  aller(lieu: Lieu, cadrage: Cadrage = {}): void {
    this.cadrages.set(lieu, cadrage)
    // Une page qu'on vient de quitter peut finir de se charger après coup : elle n'emmène plus la caméra.
    const montee = (l: Lieu | null) => [...this.scenes].some((s) => s.lieu === l)
    if (lieu !== this.presente && montee(lieu) && montee(this.presente)) return
    const change = lieu !== this.lieu
    this.lieu = lieu
    this.penche = [0, 0]
    this.main = null
    this.rebond = false
    this.cadrage = { coque: cadrage.coque ?? this.cadrage.coque, voile: cadrage.voile ?? 0 }
    this.lune = cadrage.lune ?? null
    // Premier affichage, ou animations coupées : on y est déjà.
    if (!this.arrive || this.animation !== 'cinema') this.yEtre()
    this.arrive = true
    if (change) this.regarderHeure(0)
    this.aEncrer = true
    this.reveiller()
  }

  private yEtre(): void {
    const [x, y] = PLACES[this.lieu]
    Object.assign(this.x, { x, v: 0 })
    Object.assign(this.y, { x: y, v: 0 })
    Object.assign(this.kx, { x: this.cadrage.coque[0], v: 0 })
    Object.assign(this.ky, { x: this.cadrage.coque[1], v: 0 })
    Object.assign(this.v, { x: this.cadrage.voile, v: 0 })
    this.soir = this.lune ? 1 : 0
    this.luneVue = this.lune ?? this.luneVue
  }

  /** La caméra se penche vers un cap survolé : fraction du trajet, de -1 à 1. */
  pencher(x: number, y: number): void {
    if (this.main) return
    this.penche = [x, y]
    this.reveiller()
  }

  /** La main tient le paysage et le tire : la caméra la suit de près, sans l'inertie d'un voyage. */
  tirer(x: number, y: number): void {
    this.main = [x, y]
    this.penche = [0, 0]
    this.rebond = false
    this.reveiller()
  }

  /** La main lâche avant le large : le paysage revient en se balançant, comme un bateau à son mouillage. */
  lacher(): void {
    if (!this.main) return
    this.main = null
    this.rebond = true
    this.reveiller()
  }

  /** Une page se déclare : ses plans (`data-k`) suivent la caméra. Rend de quoi la retirer. */
  monter(el: HTMLElement, lieu: Lieu): () => void {
    const scene: SceneMontee = { el, lieu, plans: [], net: false, visible: true, arrivee: null }
    this.scenes.add(scene)
    if (!this.arrive) {
      this.lieu = lieu
      this.yEtre()
    }
    this.placer()
    this.aEncrer = true
    this.reveiller()
    return () => {
      this.scenes.delete(scene)
    }
  }

  /** Prévient quand la page est sortie du champ : elle peut alors disparaître. */
  quandSortie(el: HTMLElement, suite: () => void): void {
    for (const s of this.scenes) if (s.el === el) s.arrivee = suite
    this.reveiller()
  }

  /** La page est revenue avant d'être sortie. */
  /** La page est là, ou y revient en plein voyage (retour arrière) : la caméra y retourne. */
  rester(el: HTMLElement): void {
    for (const s of this.scenes) {
      if (s.el !== el) continue
      s.arrivee = null
      this.presente = s.lieu
      if (s.lieu !== this.lieu) this.aller(s.lieu, this.cadrages.get(s.lieu))
    }
  }

  // ---------- heure et données ----------

  donnerMeteo(meteo: Conditions | null): void {
    if (!meteo || meteo === this.meteo) return
    this.meteo = meteo
    this.aEncrer = true
    this.prevenir()
    this.reveiller()
  }

  get conditions(): Conditions | null {
    return this.meteo
  }

  /** La couleur du pavillon hissé au grand mât ; null : pas de séance, pas de pavillon. */
  donnerSeance(type: string | null): void {
    const c = type ? PAVILLONS[type] : undefined
    this.pavillon = c ? [...c, 1] : [0, 0, 0, 0]
    this.reveiller()
  }

  /** Un objectif en cours allume la lampe au fond de l'eau, sous l'accueil. */
  donnerObjectif(present: boolean): void {
    this.lampe = present ? 1 : 0
    this.reveiller()
  }

  /**
   * Regarder plus tard dans la journée : le ciel, la mer et le danger suivent. 0 = maintenant.
   * `lent` : la journée se rembobine au lieu de sauter.
   */
  regarderHeure(heures: number, lent = false): void {
    const suivant = borne(heures, 0, this.horizon)
    this.lent = lent
    if (suivant === this.decalage) return
    this.decalage = suivant
    this.aEncrer = true
    this.prevenir()
    this.reveiller()
  }

  /** Jusqu'où la prévision permet de regarder, en heures. */
  get horizon(): number {
    const fin = this.meteo?.heures.at(-1)?.instant
    return fin ? borne((new Date(fin).getTime() - Date.now()) / HEURE, 0, 24) : 12
  }

  get decalageChoisi(): number {
    return this.decalage
  }

  /** L'instant que montre le monde (celui choisi, pas l'animation en cours). */
  get instant(): number {
    return Date.now() + this.decalage * HEURE
  }

  abonner = (suite: () => void): (() => void) => {
    this.abonnes.add(suite)
    return () => this.abonnes.delete(suite)
  }

  /** Suit l'heure peinte image par image (l'horloge de l'accueil) : trop vif pour passer par React. */
  surImage(suite: (instant: number, decalage: number) => void): () => void {
    this.parImage.add(suite)
    suite(Date.now() + this.decalageVu * HEURE, this.decalageVu)
    return () => this.parImage.delete(suite)
  }

  private prevenir(): void {
    for (const f of this.abonnes) f()
  }

  /** La ligne de prévision la plus proche d'un instant. */
  prevision(instant: number): Conditions['heures'][number] | null {
    let meilleure: Conditions['heures'][number] | null = null
    let ecart = Infinity
    for (const h of this.meteo?.heures ?? []) {
      const e = Math.abs(new Date(h.instant).getTime() - instant)
      if (e < ecart) {
        ecart = e
        meilleure = h
      }
    }
    return meilleure
  }

  /** Une mesure à un instant, interpolée entre les deux heures qui l'entourent. */
  private mesure(
    champ: 'nuages_pct' | 'vagues_m' | 'vent_kmh' | 'hauteur_eau_m',
    instant: number,
    defaut: number,
  ): number {
    const heures = this.meteo?.heures ?? []
    for (let i = 0; i < heures.length - 1; i++) {
      const a = new Date(heures[i]!.instant).getTime()
      const b = new Date(heures[i + 1]!.instant).getTime()
      if (instant >= a && instant <= b)
        return mix(heures[i]![champ] ?? defaut, heures[i + 1]![champ] ?? defaut, (instant - a) / (b - a))
    }
    return this.meteo?.maintenant[champ] ?? defaut
  }

  /** Où en est la marée : 0 à la plus basse des prochains jours, 1 à la plus haute. Sans données, mi-marée. */
  maree(instant: number): number {
    const hauteurs = (this.meteo?.marees ?? []).map((m) => m.hauteur_m)
    const bas = Math.min(...hauteurs)
    const haut = Math.max(...hauteurs)
    const h = this.mesure('hauteur_eau_m', instant, NaN)
    return hauteurs.length < 2 || haut - bas < 0.3 || Number.isNaN(h) ? 0.6 : borne((h - bas) / (haut - bas))
  }

  // ---------- grandes lettres sur l'eau ----------

  /**
   * Les lignes de titre posées sur l'horizon : le monde les hisse à l'ouverture et peint leur reflet.
   * À rappeler quand le texte change.
   */
  poserTitre(lignes: HTMLElement[]): void {
    this.lignes = lignes
    // Les lettres montent une fois, à l'ouverture ; arrivées en retard (réseau lent), elles montent quand même.
    if (lignes.length && this.naissance && !this.leve) {
      this.leve = Math.max(this.naissance + 260, performance.now())
      this.naissance = Math.max(this.naissance, this.leve - 900)
    }
    this.refleter()
    this.placer()
    this.aEncrer = true
    this.reveiller()
  }

  /** L'accueil défile (écran étroit) : le reflet s'éloigne avec les lettres. */
  glisserTitre(pixels: number): void {
    this.glisse = pixels
    this.aEncrer = true
    this.reveiller()
  }

  /** Lit la page comme si la caméra était arrivée : le temps de mesurer, ses plans reprennent leur place. */
  private auRepos<T>(scene: SceneMontee | undefined, lire: () => T): T {
    const deplaces = [...(scene?.plans ?? []), ...this.lignes].filter((p) => p.style.transform)
    const avant = deplaces.map((p) => p.style.transform)
    for (const p of deplaces) p.style.transform = ''
    const vu = lire()
    deplaces.forEach((p, i) => (p.style.transform = avant[i]!))
    return vu
  }

  private refleter(): void {
    const premiere = this.lignes[0]
    if (!premiere || !this.peintre?.pret || enColonne()) {
      this.heros = null
      this.secher()
      return
    }
    const plan = premiere.closest<HTMLElement>('[data-k]')
    const transform = plan?.style.transform ?? ''
    if (plan) plan.style.transform = ''
    const anciens = this.lignes.map((l) => l.style.transform)
    for (const l of this.lignes) l.style.transform = ''
    const mots = this.lignes.map((l) =>
      (l.querySelector<HTMLElement>('[data-mots]') ?? l).getBoundingClientRect(),
    )
    const gauche = Math.min(...mots.map((r) => r.left))
    const droite = Math.max(...mots.map((r) => r.right))
    const haut = Math.min(...mots.map((r) => r.top))
    const bas = Math.max(...mots.map((r) => r.bottom))
    const w = droite - gauche + 4
    const h = bas - haut
    if (w > 10 && h > 10) {
      const k = Math.min(1, 1100 / w)
      const toile = document.createElement('canvas')
      toile.width = Math.ceil(w * k)
      toile.height = Math.ceil(h * k)
      const c = toile.getContext('2d')
      if (c) {
        c.scale(k, k)
        c.fillStyle = '#fff'
        c.textBaseline = 'alphabetic'
        this.lignes.forEach((l, i) => {
          const el = l.querySelector<HTMLElement>('[data-mots]') ?? l
          const s = getComputedStyle(el)
          c.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`
          c.letterSpacing = s.letterSpacing === 'normal' ? '0px' : s.letterSpacing
          const texte = el.textContent ?? ''
          const r = mots[i]!
          c.save()
          c.translate(r.left - gauche, r.bottom - haut)
          c.scale(r.width / Math.max(1, c.measureText(texte).width), 1)
          c.fillText(texte, 0, 0)
          c.restore()
        })
        this.peintre.ecrire(toile)
        const der = this.lignes.at(-1)!
        const el = der.querySelector<HTMLElement>('[data-mots]') ?? der
        if (el !== this.pied?.el) this.secher()
        const r = mots.at(-1)!
        this.pied = { el, gauche: r.left, haut: r.top, large: r.width }
        const cadre = plan?.getBoundingClientRect()
        const [ox, oy] = plan ? getComputedStyle(plan).transformOrigin.split(' ').map(parseFloat) : [0, 0]
        this.heros = {
          l: gauche,
          // Le titre est posé sur l'horizon : son reflet part de là.
          b: HORIZON * window.innerHeight + this.glisse,
          w,
          h,
          cx: (cadre?.left ?? 0) + (ox ?? 0),
          cy: (cadre?.top ?? 0) + (oy ?? 0),
        }
      }
    }
    if (plan) plan.style.transform = transform
    this.lignes.forEach((l, i) => (l.style.transform = anciens[i]!))
  }

  /** Dans la tempête, le pied du titre trempe : les lames plus proches que lui passent devant. Les mots ne bougent pas. */
  private tremper(): void {
    const { pied, peinte } = this
    const mer = peinte?.tempete
    if (!pied || !peinte) return
    const la = Math.hypot(peinte.position[0], peinte.position[1])
    const cible = mer && !this.naissance && this.lieu === 'accueil' ? borne(1 - la * 5) : 0
    this.trempe = this.fige || !mer ? cible : mix(this.trempe, cible, 0.07)
    if (this.trempe < 0.01 || !mer) {
      this.secher(false)
      return
    }
    const W = window.innerWidth
    const H = window.innerHeight
    const points = [`${-90}px -200px`]
    for (let x = -90; x <= pied.large + 104; x += 14) {
      const px = (pied.gauche + x - W / 2) / H
      let y = -1
      for (let lame = 0; lame < TITRE; lame++)
        y = Math.max(y, eauALEcran(mer.houle, lame, px, peinte, mer.mer[0]))
      // Jamais plus d'un huitième de la lettre : elle se lit toujours d'un coup d'œil.
      const bas = Math.max((0.5 - y - peinte.camera[2] * -px) * H - pied.haut + 2, 0)
      points.push(`${x}px ${mix(bas + 120 * (1 - this.trempe), bas, this.trempe).toFixed(1)}px`)
    }
    points.push(`${pied.large + 104}px -200px`)
    pied.el.style.clipPath = `polygon(${points.join(',')})`
  }

  /** Le titre est au sec. `oublier` : il n'est plus là du tout. */
  private secher(oublier = true): void {
    if (this.pied?.el.style.clipPath) this.pied.el.style.clipPath = ''
    if (oublier) {
      this.pied = null
      this.trempe = 0
    }
  }

  // ---------- encre ----------

  /**
   * Choisit l'encre de chaque texte posé à même le monde (`data-encre`) d'après la lumière réellement
   * peinte derrière lui, là où la caméra va : la page arrive déjà lisible. Un filtre gradué, comme en
   * photo, assombrit le haut, le bas ou le milieu quand aucune des deux encres ne passe.
   */
  private encrer(n: number): void {
    const page = [...this.scenes].find((s) => s.lieu === this.lieu && !s.arrivee)
    const elements = page ? [...page.el.querySelectorAll<HTMLElement>('[data-encre]')] : []
    this.poserCiel()
    if (elements.length === 0) {
      this.filtreVoulu = [0, 0, 0]
      this.ombres.vouloir([])
      this.aEncrer = false
      this.encree = n
      return
    }
    const [x, y] = PLACES[this.lieu]
    const rembobine = Math.abs(this.decalage - this.decalageVu) > 0.02
    const decalage = rembobine ? this.decalageVu : this.decalage
    const vue: Vue = {
      x,
      y,
      kx: this.cadrage.coque[0],
      ky: this.cadrage.coque[1],
      voile: this.cadrage.voile,
      decalage,
      roulis: 0,
      ouverture: 1,
      entree: Infinity,
      filtre: [0, 0, 0],
      temps: this.tempsDuDecor(
        this.cielVu,
        rembobine ? this.tempsVu : this.tempsA(Date.now() + decalage * HEURE),
      ),
      eclair: 0,
      ciel: this.cielVu,
      // Un texte se choisit une encre qui tient même sous la foudre.
      foudre: this.animation === 'sobre' ? SANS_FOUDRE : AU_PLUS_FORT,
      lampe: this.lampe,
    }
    const lieu = this.lieu
    const repos = !this.aEncrer && !rembobine
    const suite = (carte: Carte) => {
      if (this.lieu === lieu && page?.el.isConnected) this.choisirEncres(page, elements, carte, repos)
    }
    if (this.peintre?.pret) {
      if (!this.peintre.sonder(this.etat(vue), suite, genreDe(this.cielVu))) return
    } else suite(this.carteSimple(vue))
    this.aEncrer = false
    this.encree = n
  }

  /** Sans peinture encore, la lumière se devine : le ciel en dégradé, ou une page toujours sombre. */
  private carteSimple(vue: Vue): Carte {
    const hauteur = 60
    const l = new Float32Array(hauteur)
    const sombre = this.lieu === 'streetlifting' || this.lieu === 'objectifs'
    const ciel = cielSimple(this.lumiereA(vue).L, HORIZON)
    for (let i = 0; i < hauteur; i++) {
      const y = (i + 0.5) / hauteur
      const k = Math.max(
        0,
        ciel.findLastIndex((c) => c.y <= y),
      )
      const a = ciel[k]!
      const b = ciel[Math.min(k + 1, ciel.length - 1)]!
      const t = b.y > a.y ? (y - a.y) / (b.y - a.y) : 0
      const c = a.couleur.map((v, n) => mix(v, b.couleur[n]!, t)) as Couleur
      l[i] = sombre ? 0.02 : (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) * (1 - vue.voile * 0.85)
    }
    return { l, largeur: 1, hauteur }
  }

  /** `repos` : simple vérification, rien n'a bougé que les nuages ; la lumière ne change pas pour si peu. */
  private choisirEncres(page: SceneMontee, elements: HTMLElement[], carte: Carte, repos = false): void {
    const H = window.innerHeight
    const W = window.innerWidth
    const { cadres, lignes, textes } = this.auRepos(page, () => ({
      cadres: elements.map((el) =>
        (el.querySelector<HTMLElement>('[data-mots]') ?? el).getBoundingClientRect(),
      ),
      lignes: elements.map((el) =>
        [...el.querySelectorAll<HTMLElement>('[data-mots]')].map((m) => m.getBoundingClientRect()),
      ),
      textes: elements.map((el) =>
        [el, ...el.querySelectorAll<HTMLElement>('*')].filter(ecrit).map((m) => m.getBoundingClientRect()),
      ),
    }))
    const vu = (r: DOMRect) => r.width > 0 && r.right > 0 && r.left < W && r.bottom > 0 && r.top < H
    const { l, largeur, hauteur } = carte
    /** Contraste de l'encre claire et de l'encre sombre sur un rectangle, filtre compris (monde.frag). */
    const contrastes = (r: DOMRect, [haut, bas, milieu]: Filtre, bords = 0.06): Paire => {
      const x0 = borne(Math.floor((r.left / W) * largeur), 0, largeur - 1)
      const x1 = borne(Math.ceil((r.right / W) * largeur), x0 + 1, largeur)
      const y0 = borne(Math.floor((r.top / H) * hauteur), 0, hauteur - 1)
      const y1 = borne(Math.ceil((r.bottom / H) * hauteur), y0 + 1, hauteur)
      // Quelques centaines de points suffisent à juger un fond.
      const pas = Math.max(1, Math.round(Math.sqrt(((x1 - x0) * (y1 - y0)) / 400)))
      const valeurs = new Float32Array(Math.ceil((x1 - x0) / pas) * Math.ceil((y1 - y0) / pas))
      let n = 0
      for (let y = y0; y < y1; y += pas) {
        const p = 0.5 - (y + 0.5) / hauteur
        const f =
          1 -
          mix(milieu * lisse(-0.135, -0.09, p), haut, lisse(0.06, 0.36, p)) -
          bas * (1 - lisse(-0.38, -0.2, p))
        for (let x = x0; x < x1; x += pas) valeurs[n++] = l[y * largeur + x]! * f
      }
      valeurs.sort()
      const sombre = valeurs[Math.floor(valeurs.length * bords)]!
      const clair = valeurs[Math.floor(valeurs.length * (1 - bords))]!
      return [(CLAIR + 0.05) / (clair + 0.05), (sombre + 0.05) / (SOMBRE + 0.05)]
    }
    /** Contraste d'un élément, titre compris : une lettre se juge sur sa ligne la moins lisible. */
    const lire = (i: number, f: Filtre): Paire =>
      lignes[i]!.length > 0
        ? lignes[i]!.map((m) => contrastes(m, f, 0.3)).reduce(([a, b], [c, d]): Paire => [
            Math.min(a, c),
            Math.min(b, d),
          ])
        : contrastes(cadres[i]!, f)
    // Sous la tempête tout est sombre, et ce qui brille passe : l'encre reste claire, quoi qu'on mesure à cet instant.
    const orage = this.cielVu === 'tempete'
    const gros = orage && page.lieu !== 'vie-courante'
    const deLElement = (i: number, f: Filtre): Paire => {
      const [a, b] = lire(i, f)
      return [a, gros ? 0 : b]
    }
    /** Le contraste visé : les très grandes lettres se lisent avec moins. */
    const vise = (i: number) => (lignes[i]!.length > 0 ? 3.4 : 5)
    /** Le titre et la charge posée à côté : une phrase, donc une seule encre. */
    const phrase = elements.map((el, i) => lignes[i]!.length > 0 || !!el.closest('[data-ligne]'))
    /** L'ombre d'un petit texte le sauve dès 3 de contraste. */
    const sauver = (n: Paire): number => {
      const c = Math.max(...n)
      return c > 0.6 && !enColonne() ? Math.max(c, 0.9) : c
    }
    const juger = (choix: number[], f: Filtre, ombre = false): number => {
      const notes = choix.map((i) => deLElement(i, f).map((c) => c / vise(i)) as Paire)
      const seuls = notes.filter((_, n) => !phrase[choix[n]!])
      const liees = notes.filter((_, n) => phrase[choix[n]!])
      return Math.min(
        ...seuls.map(ombre ? sauver : (n) => Math.max(...n)),
        Math.max(Math.min(9, ...liees.map((n) => n[0])), Math.min(9, ...liees.map((n) => n[1]))),
      )
    }
    /** Le filtre le plus léger qui rend tout lisible ; à défaut, celui qui s'en approche le plus. */
    const chercher = (choix: number[], filtres: Filtre[]): Filtre => {
      let mieux = -1
      let choisi = filtres[0]!
      for (const f of filtres) {
        const pire = juger(choix, f)
        if (pire > mieux + 0.012) {
          mieux = pire
          choisi = f
        }
        if (pire > 1) break
      }
      return choisi
    }
    const visibles = elements.map((_, i) => i).filter((i) => vu(cadres[i]!))
    const enBas = visibles.filter((i) => cadres[i]!.top > H * 0.66)
    const bas = chercher(enBas, FILTRES_BAS)[1]
    const enHaut = visibles.filter((i) => !enBas.includes(i))
    const filtres = FILTRES_CIEL.map(([haut, , milieu]): Filtre => [haut, bas, milieu])
    let filtre = chercher(enHaut, filtres)
    // Assombrir l'horizon lui prend ses couleurs : si l'ombre des textes suffit, il garde son éclat.
    if (filtre[2] > 0) {
      const clairs = [
        [filtre[0], bas, 0] as Filtre,
        chercher(
          enHaut,
          filtres.filter((f) => f[2] === 0),
        ),
      ]
      filtre = clairs.find((f) => juger(enHaut, f, true) > 0.88) ?? filtre
    }
    if (repos && juger(enHaut, this.filtreVoulu, true) > 0.88 && juger(enBas, this.filtreVoulu, true) > 0.88)
      filtre = this.filtreVoulu
    // La tempête garde tout son contraste : c'est l'ombre des textes, titre compris, qui les tient lisibles.
    if (gros) filtre = [0, 0, 0]
    this.filtreVoulu = filtre
    const mesures = elements.map((_, i) => (vu(cadres[i]!) ? deLElement(i, filtre) : null))
    /** L'encre de la phrase : celle qui passe partout, ou à défaut celle qui passe le mieux. */
    const note = (n: 0 | 1) =>
      Math.min(...mesures.map((m, i) => (m && phrase[i] ? m[n] / vise(i) : Infinity)))
    const zones: Zone[] = []
    // Des mots sur une même ligne (les onglets d'une page) se lisent ensemble : une seule encre, l'ombre fait le reste.
    const rangs = rangees(
      cadres.map((r, i) => (mesures[i] && !phrase[i] && r.height < H * 0.13 ? r : null)),
      W * 0.14,
    )
    const duRang = (i: number, n: 0 | 1) => Math.min(...rangs[i]!.map((k) => mesures[k]![n]))
    const avants = elements.map((el) => el.dataset.encre === 'sombre')
    elements.forEach((el, i) => {
      const mesure = mesures[i]
      if (!mesure) return
      const [clair, sombre] = mesure
      const rang = rangs[i]!
      const avant = avants[rang[0] ?? i]!
      const [a, b] = phrase[i] ? [note(0), note(1)] : rang.length > 1 ? [duRang(i, 0), duRang(i, 1)] : mesure
      // Un texte ne change d'encre que s'il y gagne vraiment : pas de clignotement au passage d'un nuage.
      const vire = avant ? a < b * 1.12 : b > a * 1.12
      const encre = vire ? 'sombre' : 'clair'
      const contraste = encre === 'sombre' ? sombre : clair
      if (el.dataset.encre !== encre) el.dataset.encre = encre
      el.dataset.juste = String(contraste < 5)
      el.dataset.contraste = contraste.toFixed(1)
      // Le filtre n'a pas suffi : ce qui est écrit là, et rien d'autre, reçoit son ombre (la lune d'à côté garde son
      // éclat) ; 5,8 parce que les petits textes sont peints d'une encre un peu passée. En tempête, tous les textes : une crête ou un éclair passeront.
      if (lignes[i]!.length === 0 && !enColonne())
        for (const r of textes[i]!) {
          if (!vu(r) || (!orage && contrastes(r, filtre)[encre === 'clair' ? 0 : 1] >= 5.8)) continue
          const { left, right, top, bottom } = r
          zones.push({
            gauche: left,
            droite: right,
            haut: top,
            bas: bottom,
            sens: encre === 'clair' ? 1 : -1,
          })
        }
      // Le ciel de la tempête peut éclater derrière le titre : une ombre légère suffit à d'aussi grandes lettres.
      if (gros)
        for (const { left, right, top, bottom } of lignes[i]!)
          zones.push({ gauche: left, droite: right, haut: top, bas: bottom, sens: 1, force: 0.5 })
      if (lignes[i]!.length > 0)
        this.encreVoulue = encre === 'clair' ? [0.93, 0.9, 0.82] : [0.004, 0.012, 0.022]
    })
    this.ombres.vouloir(zones, orage ? OMBRES_MAX / 2 : undefined)
    document.documentElement.dataset.jour = String(elements[0]?.dataset.encre === 'sombre')
    this.reveiller(false)
  }

  /** Le ciel en dégradé (large.css), à l'heure du monde. */
  private poserCiel(): void {
    const instant = Date.now() + this.decalageVu * HEURE
    const ciel = this.cielVu
    const { L } = this.lumiereA({
      decalage: this.decalageVu,
      temps: this.tempsDuDecor(ciel, this.tempsA(instant)),
      ciel,
      y: PLACES[this.lieu][1],
    })
    const noms = ['haut', 'milieu', 'horizon', 'mer', 'large', 'fond']
    cielSimple(L, HORIZON).forEach((c, i) =>
      document.documentElement.style.setProperty(`--ciel-${noms[i]}`, enCss(c.couleur)),
    )
  }

  // ---------- boucle ----------

  /** La main passe : seulement une souris ou un stylet. Le doigt, lui, fait défiler la page. */
  private toucher = (e: PointerEvent) => {
    this.dernierGeste = performance.now()
    if (this.fige || e.pointerType === 'touch') return
    this.doigts.passer(...surEcran(e))
    this.reveiller(false)
  }

  private appuyer = (e: PointerEvent) => {
    if (this.fige || !dansLeMonde(e.target)) return
    if (e.pointerType === 'touch') this.appui = [e.clientX, e.clientY]
    else this.presser(e)
  }

  /** Un doigt qui se relève sans avoir glissé a appuyé ; sinon il faisait défiler. */
  private relever = (e: PointerEvent) => {
    const debut = this.appui
    this.appui = null
    if (debut && !this.fige && Math.hypot(e.clientX - debut[0], e.clientY - debut[1]) < 10) this.presser(e)
  }

  private annuler = () => {
    this.appui = null
  }

  private presser(e: PointerEvent): void {
    const [x, y] = surEcran(e)
    const vue = this.peinte
    if (vue) this.doigts.appuyer(x, y, this.milieu(x, y, vue), { camera: vue.camera, x: vue.position[0] })
    this.reveiller(false)
  }

  /** Ce qu'il y a sous la main, dans la dernière image peinte. */
  private milieu(x: number, y: number, vue: Etat): Milieu {
    if (y < vue.surface) return 'fond'
    const [nx, ny, taille, net] = vue.navire
    const h = (y - ny) / taille
    if (net > 0.5 && h > 0 && (x - nx) / taille < 0.34 * h ** 1.55) return 'coque'
    return vue.position[1] < 0.5 && y < -Math.tan(vue.camera[1]) / 0.83 ? 'eau' : 'ciel'
  }

  /** La main agit sur le monde, puis tout s'amortit. Vrai tant que ça bouge. */
  private repondre(dt: number): boolean {
    const vue = this.peinte
    if (!vue || !this.doigts.vivant) return false
    const [x, y] = this.doigts.reponse.main
    const encore = this.doigts.avancer(
      dt,
      this.milieu(x, y, vue),
      { camera: vue.camera, x: vue.position[0] },
      {
        bouee: [vue.bouee[0], vue.bouee[1] - 0.01, vue.bouee[1] + vue.bouee[2] * 0.26],
        navire: [vue.navire[0] - vue.navire[2] * 2.5, vue.navire[1] - 0.012, vue.navire[1]],
        lampe: vue.position[1] < -0.5 ? [vue.but[0], vue.but[1]] : null,
      },
    )
    this.balancer()
    return encore
  }

  /** La corde et la lampe dessinées dans la page suivent la lumière peinte dessous (`data-balancier` : leur profondeur). */
  private balancer(): void {
    const ecart = this.doigts.reponse.lampe * window.innerHeight
    if (!ecart) {
      for (const el of this.balanciers) el.style.transform = el.style.willChange = ''
      this.balanciers = []
      return
    }
    if (!this.balanciers[0]?.isConnected)
      this.balanciers = [...document.querySelectorAll<HTMLElement>('[data-balancier]')]
    const lampe = window.innerHeight * (0.5 - LAMPE.y)
    for (const el of this.balanciers) {
      const profondeur = Number(el.dataset.balancier)
      el.style.willChange = 'transform'
      el.style.transformOrigin = '0 0'
      el.style.transform = profondeur
        ? `translateX(${((ecart * profondeur) / lampe).toFixed(2)}px)`
        : `skewX(${((Math.atan(ecart / lampe) * 180) / Math.PI).toFixed(4)}deg)`
    }
  }

  private changerVisibilite = () => {
    if (document.hidden) {
      cancelAnimationFrame(this.image)
      this.image = 0
    } else {
      this.derniere = 0
      this.dessinee = 0
      this.reveiller()
    }
  }

  private redimensionner = () => {
    this.refleter()
    this.aEncrer = true
    this.reveiller()
  }

  /** Relance le dessin, à plein régime un instant (`vif`) ou au rythme du repos. */
  reveiller(vif = true): void {
    const n = performance.now()
    if (vif) {
      this.actifJusqua = n + 260
      this.dernierGeste = n
    }
    if (this.peintre && !this.image && !document.hidden) this.image = requestAnimationFrame(this.boucle)
  }

  private boucle = (n: number) => {
    this.image = 0
    const fige = this.fige
    const dt = this.derniere ? Math.min(0.05, (n - this.derniere) / 1000) : 0.016
    this.derniere = n
    const [px, py] = PLACES[this.lieu]
    const [tx, ty] = this.main ?? this.penche
    const cx = px + tx
    const cy = py + ty
    const [kx, ky] = this.cadrage.coque
    if (this.animation === 'cinema') {
      const pas = Math.max(1, Math.ceil(dt / 0.008))
      const h = dt / pas
      const vif = this.main ? 17 : 0
      const amorti = this.rebond ? 0.42 : 1
      // Le long de la coque, un peu plus lentement : le temps de lire son nom.
      const allure = this.x.x < -0.02 || cx < -0.02 ? 4.8 : 5.4
      for (let i = 0; i < pas; i++) {
        pasDeRessort(this.x, cx, vif || (this.rebond ? 7.5 : allure), h, amorti)
        pasDeRessort(this.y, cy, vif || (this.rebond ? 7.5 : 4.9), h, amorti)
        pasDeRessort(this.kx, kx, 5, h)
        pasDeRessort(this.ky, ky, 5, h)
        pasDeRessort(this.v, this.cadrage.voile, 6, h)
      }
    } else {
      this.yEtre()
      this.x.x = cx
      this.y.x = cy
    }

    const attend = this.lieu === 'streetlifting' && !this.main && !this.rebond ? 1 : 0
    this.attente += (attend - this.attente) * (1 - Math.exp(-dt * 9))

    const ecartHeure = this.decalage - this.decalageVu
    this.decalageVu +=
      Math.abs(ecartHeure) < 0.004 || fige
        ? ecartHeure
        : ecartHeure * (1 - Math.exp(-dt * (this.lent ? 2.6 : 7)))
    const instant = Date.now() + this.decalageVu * HEURE
    for (const f of this.parImage) f(instant, this.decalageVu)

    const temps = this.tempsA(instant)
    for (const cle of ['pluie', 'neige', 'brume', 'orage'] as const) {
      const e = temps[cle] - this.tempsVu[cle]
      this.tempsVu[cle] += Math.abs(e) < 0.004 || fige ? e : e * (1 - Math.exp(-dt * 2.2))
    }
    this.foudroyer(n, dt)
    if (this.apparu < 1) {
      this.apparu = fige ? 1 : Math.min(1, this.apparu + dt / Math.max(0.01, CHANGEMENT[this.animation]))
      if (this.apparu === 1) {
        this.cielAvant = null
        this.aEncrer = true
      }
    }
    this.lampeVue += (this.lampe - this.lampeVue) * (fige ? 1 : 1 - Math.exp(-dt * 2.4))
    const doux = fige ? 1 : 1 - Math.exp(-dt * 8)
    // La nuit des pages du soir tombe et se lève avec le voile ; d'une page à l'autre, la lune glisse.
    const soir = this.lune ? 1 : 0
    this.soir +=
      Math.abs(soir - this.soir) < 0.004 || this.animation !== 'cinema'
        ? soir - this.soir
        : (soir - this.soir) * (1 - Math.exp(-dt * 4))
    if (this.lune) {
      const glisse = this.soir < 0.05 || this.animation !== 'cinema' ? 1 : 1 - Math.exp(-dt * 5)
      this.luneVue = this.luneVue.map((v, i) => mix(v, this.lune![i]!, glisse)) as [
        number,
        number,
        number,
        number,
      ]
    }
    this.filtre = this.filtre.map((f, i) => mix(f, this.filtreVoulu[i]!, doux)) as Filtre
    // L'ombre attend que la page soit posée : elle ne court pas derrière elle.
    const [ox, oy] = PLACES[this.lieu]
    this.presence = mix(this.presence, 1 - lisse(0.02, 0.2, Math.hypot(this.x.x - ox, this.y.x - oy)), doux)
    this.ombres.avancer(
      fige ? 1 : 1 - Math.exp(-dt * 5),
      this.presence,
      window.innerWidth,
      window.innerHeight,
    )
    this.encreHeros = this.encreHeros.map((c, i) => mix(c, this.encreVoulue[i]!, doux)) as Couleur

    if (this.naissance && n - this.naissance > ENTREE) {
      this.naissance = 0
      delete document.documentElement.dataset.naissance
      this.aEncrer = true
    }
    const trajet =
      Math.abs(this.x.v) + Math.abs(this.y.v) + Math.abs(this.v.v) > 0.002 ||
      Math.abs(this.x.x - cx) + Math.abs(this.y.x - cy) + Math.abs(this.v.x - this.cadrage.voile) > 0.0006 ||
      Math.abs(this.kx.v) + Math.abs(this.ky.v) > 0.003
    if (!trajet && this.rebond) this.rebond = false
    const defile = Math.abs(ecartHeure) > 0.004
    const repond = !fige && this.repondre(dt)
    // Un dessin ou un ciel en remplace un autre : le fondu veut toutes ses images.
    const change = this.apparu < 1 || (!!this.peintre?.enRelais && !fige)
    if (trajet || defile || repond || change || this.soir !== soir || this.naissance > 0)
      this.actifJusqua = n + 120
    const rapide = n < this.actifJusqua

    // Plein régime pendant un mouvement ; 30 images par seconde au repos (60 sous la pluie) ; 12 après deux minutes sans personne.
    const decor = this.tempsDuDecor(this.cielVu, this.tempsVu)
    const tombe = decor.pluie + decor.neige > 0.02
    const intervalle = rapide ? 0 : n - this.dernierGeste > 12e4 ? 82 : tombe ? 16 : 32
    if (n - this.dessinee >= intervalle - 1.5 || fige) {
      if (rapide && this.dessinee && !fige) this.mesurer(n - this.dessinee)
      this.horloge += fige ? 0 : Math.min(0.1, (n - (this.dessinee || n)) / 1000)
      this.dessinee = n
      this.placer()
      this.peindre()
      // L'encre se choisit avant d'arriver, suit la journée qui défile, et se vérifie de loin en loin.
      if (
        n - this.encree >
        (this.aEncrer ? 90 : defile ? 200 : this.cielVu === 'tempete' ? ENCRE_REPOS / 2 : ENCRE_REPOS)
      )
        this.encrer(n)
      if (!this.peintre?.pret && defile) this.poserCiel()
    }
    if (trajet) this.aEncrer = true
    // Choisir l'encre a pu déjà demander l'image suivante, ou une page fermer le monde : jamais deux boucles.
    if (!fige || rapide || this.aEncrer) this.reveiller(false)
  }

  /** L'orage : un éclair de temps en temps, qui se rallume une fois avant de s'éteindre. Seulement en cinéma. */
  private foudroyer(n: number, dt: number): void {
    if (this.cielVu === 'tempete')
      this.foudre =
        this.animation === 'cinema'
          ? this.orage.avancer(dt, this.peinte?.camera[0] ?? 0)
          : this.fige
            ? FIGEE
            : SANS_FOUDRE
    this.eclair *= Math.exp(-dt * 7)
    if (this.tempsVu.orage < 0.5 || this.animation !== 'cinema') return
    if (!this.prochainEclair) this.prochainEclair = n + 2500 + Math.random() * 6000
    if (n < this.prochainEclair) return
    const rappel = this.eclair < 0.05
    this.eclair = rappel ? 0.32 : 0.55
    this.prochainEclair = n + (rappel ? 130 : 5000 + Math.random() * 11000)
  }

  private mesurer(duree: number): void {
    if (this.peintre?.chronometre) return
    this.durees.push(duree)
    if (this.durees.length < 24) return
    this.durees.sort((a, b) => a - b)
    const mediane = this.durees[12]!
    if (mediane > 19.5) this.peintre?.qualite(0.84)
    this.durees = []
  }

  /** Les pages suivent la caméra : chaque plan à sa profondeur. */
  private placer(): void {
    const W = window.innerWidth
    const H = window.innerHeight
    let bouge = false
    for (const s of [...this.scenes]) {
      const [px, py] = PLACES[s.lieu]
      const dx = px - this.x.x
      const dy = py - this.y.x
      const d = Math.hypot(dx, dy)
      const visible = d < 0.93
      if (visible !== s.visible) {
        s.visible = visible
        s.el.style.visibility = visible ? '' : 'hidden'
      }
      if (!visible) {
        const suite = s.arrivee
        s.arrivee = null
        suite?.()
        continue
      }
      if (d < 0.0004) {
        if (!s.net) {
          s.net = true
          for (const p of s.plans.length ? s.plans : this.plans(s)) {
            p.style.transform = ''
            p.style.opacity = ''
            p.style.willChange = ''
          }
          s.plans = []
        }
        continue
      }
      if (s.net || s.plans.length === 0) s.plans = this.plans(s)
      s.net = false
      bouge = true
      const interieur = s.lieu !== 'accueil'
      // Devant la coque, la page attend que le nom du navire soit passé.
      const opacite = borne(
        s.lieu === 'streetlifting' ? mix(1.1 - d * 2.2, 1.3 - d * 9, this.attente) : 1.1 - d * 2.2,
      ).toFixed(3)
      for (const p of s.plans) {
        const k = Number(p.dataset.k) || 1.2
        const zoom = interieur ? 1 - d * 0.1 * k : 1 + d * 0.16 * k
        p.style.willChange = 'transform, opacity'
        p.style.transform = `translate3d(${(dx * W * 0.62 * k).toFixed(1)}px,${(-dy * H * 0.8 * k).toFixed(1)}px,0) scale(${zoom.toFixed(4)})`
        p.style.opacity = opacite
      }
    }
    document.documentElement.toggleAttribute('data-voyage', bouge)
    this.lignes.forEach((l, i) => {
      const r = this.montee(i)
      const t = r < 1 ? `translateY(${((1 - r) * 112).toFixed(2)}%)` : ''
      if (l.style.transform !== t) l.style.transform = t
    })
  }

  /** Où en est la ligne `i` du titre, hissée hors de l'eau : 0 dessous, 1 en place. */
  private montee(i: number): number {
    if (!this.naissance) return 1
    if (!this.leve) return 0
    return hisse((performance.now() - this.leve - i * 130) / 1250)
  }

  private plans(s: SceneMontee): HTMLElement[] {
    const plans = [...s.el.querySelectorAll<HTMLElement>('[data-k]')]
    return plans.length ? plans : [s.el]
  }

  /** Le temps qu'il fait à un instant, d'après l'heure de prévision la plus proche. */
  private tempsA(instant: number): Temps {
    const code = this.prevision(instant)?.code_meteo ?? this.meteo?.maintenant.code_meteo
    return tempsQuIlFait(code)
  }

  /** Le temps du décor : celui du dehors, ou celui du ciel choisi. */
  private tempsDuDecor(ciel: Ciel, dehors: Temps): Temps {
    return ciel === 'direct' ? dehors : DECORS[ciel].temps
  }

  /** L'instant peint et sa lumière : celle de l'heure, ternie quand le ciel se ferme. */
  private lumiereA(vue: Pick<Vue, 'decalage' | 'temps' | 'ciel' | 'y'>): {
    instant: number
    L: Lumiere
    nuages: number
    vagues: number
  } {
    const instant = Date.now() + vue.decalage * HEURE
    const decor = vue.ciel === 'direct' ? null : DECORS[vue.ciel]
    const moment: Instant =
      decor?.heure === undefined
        ? momentDuJour(instant, this.meteo?.soleil)
        : { reference: decor.heure, hausse: 0 }
    const nuages = decor?.nuages ?? this.mesure('nuages_pct', instant, 45) / 100
    const vagues = decor?.vagues ?? this.mesure('vagues_m', instant, 0.5)
    // Au-dessus de la tempête, le ciel est dégagé.
    if (vue.ciel === 'tempete')
      return { instant, L: lumiereDeTempete(moment, lisse(0.3, 0.75, vue.y)), nuages: 0.5, vagues }
    const { pluie, neige, brume, orage } = vue.temps
    const ferme = borne(
      lisse(0.8, 1, nuages) * 0.3 + pluie * 0.45 + neige * 0.3 + brume * 0.25 + orage * 0.2,
      0,
      0.85,
    )
    return { instant, L: ternir(lumiere(moment.reference, moment.hausse), ferme), nuages, vagues }
  }

  private peindre(): void {
    if (!this.peintre?.pret) return
    if (this.cielAvant && this.apparu < 1) {
      // L'ancien ciel dessous, le nouveau par-dessus, de plus en plus présent.
      const avant = this.cielAvant
      this.peintre.peindre(this.vueDuMoment(avant), genreDe(avant))
    }
    this.peinte = this.vueDuMoment(this.cielVu)
    this.peintre.fondu = !this.fige
    this.peintre.peindre(this.peinte, genreDe(this.cielVu), lisse(0, 1, this.apparu))
    this.tremper()
  }

  /** Ce qu'on voit à cet instant, sous un ciel. */
  private vueDuMoment(ciel: Ciel): Etat {
    const t = this.naissance ? performance.now() - this.naissance : Infinity
    return this.etat(
      {
        x: this.x.x,
        y: this.y.x,
        kx: this.kx.x,
        ky: this.ky.x,
        voile: this.v.x,
        decalage: this.decalageVu,
        roulis: this.animation === 'cinema' ? this.x.v * -0.018 : 0,
        ouverture: sorti(t / 1700),
        entree: t / 1000,
        filtre: this.filtre,
        temps: this.tempsDuDecor(ciel, this.tempsVu),
        eclair: ciel === 'direct' ? this.eclair : 0,
        ciel,
        foudre: this.foudre,
      },
      true,
    )
  }

  /**
   * La mer de la tempête : ses lames, l'œil qui monte avec elles, le phare, et comment le navire et la bouée
   * s'y tiennent. `g` : 0 la bouée au loin, 1 la bouée de Marine, dans les creux tout proches.
   */
  private grosTemps(vue: Vue, camera: Etat['camera'], navire: Quatre, bouee: Quatre, g: number) {
    const doux = this.animation === 'sobre'
    const horloge = (this.fige ? INSTANT_FIGE : this.horloge) * (doux ? 0.6 : 1)
    const force = doux ? 0.62 : 1
    const houle: Houle = houleA(horloge, force)
    const oeil = 1.55 + 0.18 * Math.sin(horloge * 0.47)
    const regard = { camera, position: [vue.x, vue.y] as const }
    /** Ce qui flotte sur une lame : sa hauteur à l'écran, et comment il penche. */
    const sur = (lame: number, x: number, demi: number): [number, number] => {
      const [a, b, c] = [-1, 0, 1].map((e) => eauALEcran(houle, lame, x + e * demi, regard, oeil)) as [
        number,
        number,
        number,
      ]
      return [(a + 2 * b + c) / 4, Math.atan2(c - a, demi * 2)]
    }
    const [r] = LAMES[NAVIRE]!
    const milieu = navire[0] - navire[2] * 2.5
    const demi = navire[2] * 2.4
    const [ny, np] = sur(NAVIRE, milieu, demi)
    const [loin, pres] = [sur(BOUEE, bouee[0], bouee[2] * 0.5), sur(1, bouee[0], bouee[2] * 0.4)]
    const s = (camera[0] + Math.atan(milieu * 0.83)) * r + vue.x * 3
    const [gerbe, graine] = navire[3] < 1 ? gerbeA(horloge, force, s, demi * r * 0.83) : [0, 0]
    return {
      navire: ny - navire[2] * 0.12,
      bouee: mix(loin[0], pres[0], g) - bouee[1] - bouee[2] * 0.1,
      balance: [
        borne(mix(loin[1], pres[1], g) * -0.8, -0.42, 0.42) + (doux ? 0 : 0.05 * Math.sin(horloge * 1.3)),
        borne(np * 0.9, -0.21, 0.21),
      ],
      tempete: {
        // Dans un espace on lit : l'éclair garde son trait, sa lueur baisse d'un tiers pour ne pas laver les textes.
        foudre: [
          vue.foudre[0],
          vue.foudre[1],
          vue.foudre[2],
          vue.foudre[3] * (1 - 0.35 * Math.min(1, Math.hypot(vue.x, vue.y))),
        ] as Quatre,
        mer: [
          oeil,
          0.5 + 0.5 * Math.sin(horloge * 0.41) * Math.sin(horloge * 0.173 + 1),
          horloge * 0.62,
          force,
        ] as Quatre,
        flotte: [
          r * 1.1 * (1 - navire[3]),
          mix(LAMES[BOUEE]![0], LAMES[1]![0], g) * 1.13,
          gerbe,
          graine,
        ] as Quatre,
        houle,
      },
    }
  }

  /** Tout ce que le peintre doit savoir pour peindre une vue. `touche` : avec ce que la main y fait. */
  private etat(vue: Vue, touche = false): Etat {
    const reponse = touche ? this.doigts.reponse : AU_REPOS
    const [lx, ly, lr, le] = touche ? this.luneVue : (this.lune ?? this.luneVue)
    const W = window.innerWidth
    const H = window.innerHeight
    const { x, y } = vue
    const { instant, L, nuages, vagues } = this.lumiereA(vue)
    const A = W / H
    const u = Math.min(W / 1920, H / 940)
    const e = lisse(0, 1, borne(-x))
    const g = lisse(0, 1, borne(x))
    // Au loin, le navire et la bouée suivent la taille des lettres ; en colonne, ils tiennent sous elles.
    const colonne = enColonne()
    const k = colonne ? 0.42 : Math.min(1, (u * 940) / H)
    const kb = colonne ? 0.7 : Math.max(0.85, k)
    const loin = 0.048 * k
    const taille = Math.exp(mix(Math.log(loin), Math.log(1.25), e))
    const pres = (taille - loin) / (1.25 - loin)
    const boueeLoin = 0.05 * kb
    // De près, elle tient dans les trois dixièmes de droite : les chiffres de la page s'arrêtent avant.
    const place = Math.min(1, A * 0.475)
    const grande = 0.33 * place
    const b = Math.exp(mix(Math.log(boueeLoin), Math.log(grande), g))
    const presBouee = (b - boueeLoin) / (grande - boueeLoin)
    const pitch =
      y > 0
        ? mix(0.1, 0.165, y) + 0.13 * Math.sin(Math.PI * borne(y))
        : y < 0
          ? 0.1 + y * 0.25
          : x > 0
            ? 0.1
            : mix(0.1, 0.12, -x)
    const horizon = -Math.tan(pitch) / 0.83
    const descente = y > 0 ? horizon + 0.12 : 0
    const plonge = y < 0 ? horizon + 0.12 : 0
    const lacet = x * (x > 0 ? 1.32 : 1.12) + borne(y) * (L.azimut - 0.4)

    // En colonne, la page défile : le navire et la bouée s'écartent et la nuit tombe derrière le texte.
    const largue = colonne ? lisse(0, 170, this.glisse) : 0

    // L'entrée en scène : le navire vient de la gauche, la bouée remonte, l'astre se lève.
    const navireEntre = 1 - sorti(vue.entree / 2.1)
    const boueeEntre = 1 - hisse((vue.entree - 0.35) / 1.5)
    const astreEntre = 1 - sorti((vue.entree - 0.15) / 2.1)
    const maree = this.maree(instant)
    const flot = (maree - 0.6) * 0.014

    let heros: Quatre = [0, 0, 1, 1]
    let heroVisible = 0
    if (this.heros && [...this.scenes].some((s) => s.lieu === 'accueil' && s.visible)) {
      const d = Math.hypot(x, y)
      const zoom = 1 + d * 0.16 * 1.15
      const t = this.heros
      const X = (t.l - t.cx) * zoom + t.cx - x * W * 0.62 * 1.15
      const Y = (t.b - this.glisse - t.cy) * zoom + t.cy + y * H * 0.8 * 1.15
      heros = [(X - W / 2) / H, 0.5 - Y / H, (t.w * zoom) / H, (t.h * zoom) / H]
      heroVisible = borne(1.05 - d * 2.2) * borne(1 - this.glisse / 90)
    }

    const danger = this.prevision(instant)?.danger ?? this.meteo?.danger.niveau ?? 'inconnu'
    const phase = phaseDeLaLune(instant)
    const eclat = L.lune ? mix(0.3, 1, 0.5 - 0.5 * Math.cos(phase * 2 * Math.PI)) : 1
    const { pluie, neige, brume } = vue.temps
    // Au-dessus des nuages il ne pleut pas ; devant la coque, la pluie s'efface derrière la page.
    const dehors = borne(1 - y * 1.6) * (1 - 0.65 * e)
    const gros = vue.ciel === 'tempete'
    const etat: Etat = {
      temps: gros && this.fige ? INSTANT_FIGE : this.horloge,
      position: [x, y],
      surface: y < -0.001 ? mix(-0.66, 0.56, lisse(-0.02, 1, -y)) : -9,
      filtre: vue.filtre,
      voile: Math.max(borne(vue.voile) * 0.94, largue * 0.85),
      camera: [lacet, pitch, vue.roulis],
      lumiere: L,
      couverture: borne(0.42 + nuages * 0.3 + (pluie + neige) * 0.12, 0.42, 0.84),
      vagues: 0.55 + vagues * 0.75,
      phase,
      astre: this.astreALEcran(L.direction, lacet, pitch, mix(L.rayon, L.rayon * 1.9, borne(y)), astreEntre),
      miroitement: eclat,
      navire: [
        mix(-A / 2 + 0.302 * k - largue * 0.3, vue.kx, pres) -
          Math.max(0, x) * A * 1.05 -
          navireEntre * 0.42 * (1 - e) +
          passage(-x),
        mix(-0.137 + flot, vue.ky, pres) + descente * (1 - pres) + plonge,
        taille,
        lisse(0.06, 0.34, -x),
      ],
      bouee: [
        mix(
          A / 2 - 0.1 * kb + largue * 0.15,
          A / 2 - (0.44 - 0.3 * borne(2.04 - A, 0, 0.44)) * place,
          presBouee,
        ) -
          Math.min(0, x) * A * 0.9,
        mix(-0.165 + flot * 1.4, -0.225 + flot * 1.4, presBouee) + descente + plonge - boueeEntre * 0.13,
        b,
        borne(1 - Math.max(0, -x) * 2.4),
      ],
      danger: COULEUR_DANGER[danger],
      heros,
      monte: this.naissance && vue.entree !== Infinity ? -(1 - this.montee(0)) * 0.45 : 0,
      heroVisible,
      ouverture: vue.ouverture,
      encre: this.encreHeros,
      // La lampe est à l'aplomb de sa place dans Objectifs : on plonge, elle monte droit vers nous.
      but: [
        mix(Math.min(LAMPE.x, (PLOMB.x * u) / H), LAMPE.x, borne(-y)) + reponse.lampe,
        mix(-0.5 + (PLOMB.y * u) / H, LAMPE.y, lisse(0, 1, -y)),
        0.34 * borne(1 - Math.max(Math.abs(x), Math.max(y, 0) * 2)),
        borne(-y * 1.6),
      ],
      meteo: [pluie * dehors, neige * dehors, brume, vue.eclair],
      ambiance: [
        maree,
        gros ? 1 : borne(this.mesure('vent_kmh', instant, 15) / 60),
        vue.lampe ?? this.lampeVue,
      ],
      pavillon: this.pavillon,
      reponse,
      soir: [(lx - 0.5) * A, 0.5 - ly, lr, touche ? this.soir : this.lune ? 1 : 0, le],
      ombres: touche ? this.ombres : null,
      tempete: null,
    }
    if (!gros) return etat
    // Tout se balance avec la houle : la caméra un peu, ce qui flotte beaucoup. De près, la coque ne bouge pas : on y écrit.
    if (this.animation === 'cinema')
      etat.camera[2] += 0.007 * Math.sin(this.horloge * 0.52) * (1 - e) * borne(1 - Math.abs(y) * 1.5)
    const g2 = this.grosTemps(vue, etat.camera, etat.navire, etat.bouee, presBouee)
    etat.navire[1] = mix(g2.navire, etat.navire[1], pres)
    etat.bouee[1] += g2.bouee
    const [bb, bn, bz] = reponse.balance
    etat.reponse = { ...reponse, balance: [bb + g2.balance[0]!, bn + g2.balance[1]!, bz] }
    etat.tempete = g2.tempete
    return etat
  }

  /** Le soleil ou la lune, projeté à l'écran : un disque rond partout, et un rayon nul derrière soi. */
  private astreALEcran(
    [sx, sy, sz]: Couleur,
    lacet: number,
    pitch: number,
    rayon: number,
    entre: number,
  ): [number, number, number] {
    const x = sx * Math.cos(lacet) - sz * Math.sin(lacet)
    const z1 = sx * Math.sin(lacet) + sz * Math.cos(lacet)
    const y = sy * Math.cos(pitch) - z1 * Math.sin(pitch)
    const z = sy * Math.sin(pitch) + z1 * Math.cos(pitch)
    if (z < 0.08) return [0, 0, 0]
    return [x / z / 0.83, y / z / 0.83 - entre * 0.16, rayon / 0.83]
  }
}

/** Un point de la fenêtre, en hauteurs d'écran depuis le milieu, vers le haut : les unités du shader. */
const surEcran = (e: PointerEvent): [number, number] => [
  (e.clientX - window.innerWidth / 2) / window.innerHeight,
  0.5 - e.clientY / window.innerHeight,
]

/** Un appui sur un bouton ou un champ est pour lui ; le monde n'entend que ce qui tombe à côté. */
const dansLeMonde = (cible: EventTarget | null): boolean =>
  !(cible instanceof Element) ||
  !cible.closest(
    'a, button, input, select, textarea, label, summary, [role="button"], [role="dialog"], [data-panneau]',
  )

/** Le monde, unique : le contexte de dessin survit aux changements de page. */
export const monde = new Monde()

// En développement, les captures choisissent l'heure : __monde.regarderHeure(11).
if (import.meta.env.DEV) (window as unknown as { __monde?: Monde }).__monde = monde
