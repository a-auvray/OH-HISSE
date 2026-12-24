import type { Conditions } from '../../../api/types'
import type { IdEspace } from '../../../espaces/espaces'
import type { NiveauAnimation } from '../../types'
import {
  borne,
  type Couleur,
  COUCHER,
  heureDeReference,
  hisse,
  LEVER,
  lisse,
  lumiere,
  mix,
  pasDeRessort,
  phaseDeLaLune,
  type Ressort,
  sorti,
} from './lumiere'
import { type Etat, Peintre, type Quatre } from './peintre'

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
/** L'objectif, une lampe sous la surface. */
export const LAMPE = { x: 0.36, y: -0.23 }
const HEURE = 36e5
/** L'horizon sur l'accueil, en fraction de la hauteur de l'écran. */
export const HORIZON = 0.6209

class Monde {
  private peintre: Peintre | null = null
  private animation: NiveauAnimation = 'cinema'
  private lieu: Lieu = 'accueil'
  private x: Ressort = { x: 0, v: 0 }
  private y: Ressort = { x: 0, v: 0 }
  private kx: Ressort = { x: COQUE_PLEINE[0], v: 0 }
  private ky: Ressort = { x: COQUE_PLEINE[1], v: 0 }
  private v: Ressort = { x: 0, v: 0 }
  private cadrage: Required<Cadrage> = { coque: COQUE_PLEINE, voile: 0 }
  /** La caméra penche déjà vers le cap survolé, ou suit la main qui tire. */
  private penche: [number, number] = [0, 0]
  private scenes = new Set<SceneMontee>()
  private meteo: Conditions | null = null
  private recuperation = 1
  /** Décalage choisi par l'utilisateur, en heures : 0 = maintenant. */
  private decalage = 0
  private decalageVu = 0
  private abonnes = new Set<() => void>()
  private horloge = Math.random() * 200 + 20
  private image = 0
  private derniere = 0
  private dessinee = 0
  private actifJusqua = 0
  private dernierGeste = 0
  private durees: number[] = []
  private aEncrer = true
  private filtre: [number, number] = [0, 0]
  private ouverture = 0
  private monte = 0
  private naissance = 0
  private heros: { l: number; b: number; w: number; h: number; cx: number; cy: number } | null = null
  private lignes: HTMLElement[] = []
  private encreHeros: Couleur = [0.93, 0.9, 0.82]

  // ---------- vie ----------

  /** Pose le monde derrière l'appli. Sans effet s'il y est déjà. */
  installer(animation: NiveauAnimation): void {
    this.regler(animation)
    if (this.peintre) return
    const peintre = new Peintre()
    this.peintre = peintre
    document.body.prepend(peintre.toile)
    if (peintre.ouvrir()) document.documentElement.dataset.mondePeint = ''
    else peintre.toile.hidden = true
    if (animation === 'immobile') {
      this.ouverture = 1
      this.monte = 9
    } else {
      this.ouverture = 0
      this.monte = 0
      this.naissance = performance.now()
    }
    window.addEventListener('resize', this.redimensionner)
    window.addEventListener('pointermove', this.toucher, { passive: true })
    document.addEventListener('visibilitychange', this.changerVisibilite)
    void document.fonts?.ready.then(() => this.redimensionner())
    this.reveiller()
  }

  liberer(): void {
    cancelAnimationFrame(this.image)
    this.image = 0
    window.removeEventListener('resize', this.redimensionner)
    window.removeEventListener('pointermove', this.toucher)
    document.removeEventListener('visibilitychange', this.changerVisibilite)
    this.peintre?.fermer()
    this.peintre = null
    delete document.documentElement.dataset.mondePeint
  }

  regler(animation: NiveauAnimation): void {
    if (animation === this.animation) return
    this.animation = animation
    this.reveiller()
  }

  private get fige(): boolean {
    return this.animation === 'immobile'
  }

  // ---------- voyage ----------

  /** Met le cap sur un lieu. Le trajet part d'où l'on est, même au milieu d'un autre. */
  aller(lieu: Lieu, cadrage: Cadrage = {}): void {
    const change = lieu !== this.lieu
    this.lieu = lieu
    this.penche = [0, 0]
    this.cadrage = { coque: cadrage.coque ?? this.cadrage.coque, voile: cadrage.voile ?? 0 }
    // Premier affichage, ou animations coupées : on y est déjà.
    if (this.animation !== 'cinema' || (this.naissance && performance.now() - this.naissance < 400)) {
      const [x, y] = PLACES[lieu]
      Object.assign(this.x, { x, v: 0 })
      Object.assign(this.y, { x: y, v: 0 })
      Object.assign(this.kx, { x: this.cadrage.coque[0], v: 0 })
      Object.assign(this.ky, { x: this.cadrage.coque[1], v: 0 })
      Object.assign(this.v, { x: this.cadrage.voile, v: 0 })
    }
    if (change) this.regarderHeure(0)
    this.aEncrer = true
    this.reveiller()
  }

  /** La caméra se penche (survol d'un cap, main qui tire) : fraction du trajet, de -1 à 1. */
  pencher(x: number, y: number): void {
    this.penche = [x, y]
    this.reveiller()
  }

  /** Une page se déclare : ses plans (`data-k`) suivent la caméra. Rend de quoi la retirer. */
  monter(el: HTMLElement, lieu: Lieu): () => void {
    const scene: SceneMontee = { el, lieu, plans: [], net: false, visible: true, arrivee: null }
    this.scenes.add(scene)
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
  rester(el: HTMLElement): void {
    for (const s of this.scenes) if (s.el === el) s.arrivee = null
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

  /** L'anneau autour de l'astre, dans Vie courante : 0 à 1. */
  donnerRecuperation(p: number): void {
    this.recuperation = borne(p)
    this.reveiller()
  }

  /** Regarder plus tard dans la journée : le ciel, la mer et le danger suivent. 0 = maintenant. */
  regarderHeure(heures: number): void {
    const suivant = borne(heures, 0, this.horizon)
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
  private mesure(champ: 'nuages_pct' | 'vagues_m', instant: number, defaut: number): number {
    const heures = this.meteo?.heures ?? []
    for (let i = 0; i < heures.length - 1; i++) {
      const a = new Date(heures[i]!.instant).getTime()
      const b = new Date(heures[i + 1]!.instant).getTime()
      if (instant >= a && instant <= b)
        return mix(heures[i]![champ] ?? defaut, heures[i + 1]![champ] ?? defaut, (instant - a) / (b - a))
    }
    return this.meteo?.maintenant[champ] ?? defaut
  }

  // ---------- grandes lettres sur l'eau ----------

  /**
   * Les lignes de titre posées sur l'horizon : le monde les hisse à l'ouverture et peint leur reflet.
   * À rappeler quand le texte change.
   */
  poserTitre(lignes: HTMLElement[]): void {
    this.lignes = lignes
    this.refleter()
    this.reveiller()
  }

  private refleter(): void {
    const premiere = this.lignes[0]
    if (!premiere || !this.peintre?.pret) {
      this.heros = null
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
        const cadre = plan?.getBoundingClientRect()
        const [ox, oy] = plan ? getComputedStyle(plan).transformOrigin.split(' ').map(parseFloat) : [0, 0]
        this.heros = {
          l: gauche,
          // Le titre est posé sur l'horizon : son reflet part de là.
          b: HORIZON * window.innerHeight,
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

  // ---------- encre ----------

  /**
   * Choisit l'encre de chaque texte posé à même le monde (`data-encre`) d'après la lumière réellement
   * peinte derrière lui. Un filtre gradué, comme en photo, assombrit le haut ou le bas si rien ne passe.
   */
  private encrer(): void {
    const peintre = this.peintre
    if (!peintre?.pret) return
    const elements = [...this.scenes]
      .filter((s) => s.lieu === this.lieu)
      .flatMap((s) => [...s.el.querySelectorAll<HTMLElement>('[data-encre]')])
    if (elements.length === 0) {
      this.filtre = [0, 0]
      return
    }
    const H = window.innerHeight
    const W = window.innerWidth
    const cadres = elements.map((el) => {
      const cible = el.querySelector<HTMLElement>('[data-mots]') ?? el
      return cible.getBoundingClientRect()
    })
    const vu = (r: DOMRect) => r.width > 0 && r.right > 0 && r.left < W && r.bottom > 0 && r.top < H
    const contrastes = (r: DOMRect): [number, number] => {
      const l = peintre.lire(r)
      return l ? [(CLAIR + 0.05) / (l[1] + 0.05), (l[0] + 0.05) / (SOMBRE + 0.05)] : [21, 1]
    }
    const chercher = (cote: 0 | 1, zone: (r: DOMRect) => boolean) => {
      const concernes = cadres.filter((r) => vu(r) && zone(r))
      if (concernes.length === 0) return
      let mieux = 0
      let choisi = 0
      for (let f = 0; f <= 0.72; f += 0.12) {
        this.filtre[cote] = f
        this.peindre()
        const pire = Math.min(...concernes.map((r) => Math.max(...contrastes(r))))
        if (pire > mieux + 0.15) {
          mieux = pire
          choisi = f
        }
        if (pire > 4.9) break
      }
      this.filtre[cote] = choisi
    }
    this.filtre = [0, 0]
    chercher(0, (r) => r.bottom < H * 0.24)
    chercher(1, (r) => r.top > H * 0.66)
    this.peindre()
    elements.forEach((el, i) => {
      const r = cadres[i]!
      if (!vu(r)) return
      const [clair, sombre] = contrastes(r)
      const grand = el.querySelector('[data-mots]') !== null
      const encre = (grand && sombre > 3.1) || sombre > clair ? 'sombre' : 'clair'
      el.dataset.encre = encre
      el.dataset.juste = String(Math.max(clair, sombre) < 5)
      el.dataset.contraste = Math.max(clair, sombre).toFixed(1)
      if (grand) this.encreHeros = encre === 'clair' ? [0.93, 0.9, 0.82] : [0.004, 0.012, 0.022]
    })
    document.documentElement.dataset.jour = String(elements[0]?.dataset.encre === 'sombre')
  }

  // ---------- boucle ----------

  private toucher = () => {
    this.dernierGeste = performance.now()
  }

  private changerVisibilite = () => {
    if (document.hidden) {
      cancelAnimationFrame(this.image)
      this.image = 0
    } else {
      this.derniere = 0
      this.reveiller()
    }
  }

  private redimensionner = () => {
    this.peintre?.taille()
    this.refleter()
    this.aEncrer = true
    this.reveiller()
  }

  reveiller(): void {
    const n = performance.now()
    this.actifJusqua = n + 260
    this.dernierGeste = n
    if (this.peintre && !this.image && !document.hidden) this.image = requestAnimationFrame(this.boucle)
  }

  private boucle = (n: number) => {
    this.image = 0
    const fige = this.fige
    const dt = this.derniere ? Math.min(0.05, (n - this.derniere) / 1000) : 0.016
    this.derniere = n
    const [px, py] = PLACES[this.lieu]
    const cx = px + this.penche[0]
    const cy = py + this.penche[1]
    const [kx, ky] = this.cadrage.coque
    if (this.animation === 'cinema') {
      const pas = Math.max(1, Math.ceil(dt / 0.008))
      const h = dt / pas
      for (let i = 0; i < pas; i++) {
        pasDeRessort(this.x, cx, 5.4, h)
        pasDeRessort(this.y, cy, 4.9, h)
        pasDeRessort(this.kx, kx, 5, h)
        pasDeRessort(this.ky, ky, 5, h)
        pasDeRessort(this.v, this.cadrage.voile, 6, h)
      }
    } else {
      Object.assign(this.x, { x: cx, v: 0 })
      Object.assign(this.y, { x: cy, v: 0 })
      Object.assign(this.kx, { x: kx, v: 0 })
      Object.assign(this.ky, { x: ky, v: 0 })
      Object.assign(this.v, { x: this.cadrage.voile, v: 0 })
    }
    const ecartHeure = this.decalage - this.decalageVu
    this.decalageVu +=
      Math.abs(ecartHeure) < 0.004 || fige ? ecartHeure : ecartHeure * (1 - Math.exp(-dt * 7))
    if (this.naissance && n - this.naissance > 3300) {
      this.naissance = 0
      this.ouverture = 1
      this.monte = 9
      this.aEncrer = true
    }
    const bouge =
      Math.abs(this.x.v) + Math.abs(this.y.v) + Math.abs(this.v.v) > 0.002 ||
      Math.abs(this.x.x - cx) + Math.abs(this.y.x - cy) + Math.abs(this.v.x - this.cadrage.voile) > 0.0006 ||
      Math.abs(this.kx.v) + Math.abs(this.ky.v) > 0.003 ||
      Math.abs(ecartHeure) > 0.004 ||
      this.naissance > 0
    if (bouge) this.actifJusqua = n + 120
    const rapide = n < this.actifJusqua

    // Plein régime pendant un mouvement ; 30 images par seconde au repos ; 12 après deux minutes sans personne.
    const intervalle = rapide ? 0 : n - this.dernierGeste > 12e4 ? 82 : 32
    if (n - this.dessinee >= intervalle - 1.5 || fige) {
      if (rapide && this.dessinee && !fige) this.mesurer(n - this.dessinee)
      this.horloge += fige ? 0 : Math.min(0.1, (n - (this.dessinee || n)) / 1000)
      this.dessinee = n
      if (this.naissance) {
        const t = (n - this.naissance) / 1000
        this.ouverture = sorti(t / 2.1)
        this.monte = t
      }
      this.placer()
      this.peindre()
      if (!rapide && this.aEncrer) {
        this.aEncrer = false
        this.encrer()
      }
    }
    if (rapide) this.aEncrer = true
    if (!fige || rapide) this.image = requestAnimationFrame(this.boucle)
  }

  private mesurer(duree: number): void {
    this.durees.push(duree)
    if (this.durees.length < 24) return
    this.durees.sort((a, b) => a - b)
    const mediane = this.durees[12]!
    if (mediane > 19.5) this.peintre?.qualite(0.84)
    else if (mediane < 9 && (this.peintre?.pixels ?? 1e9) < 4e5) this.peintre?.qualite(1.1)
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
      const opacite = borne(1.1 - d * 2.2).toFixed(3)
      for (const p of s.plans) {
        const k = Number(p.dataset.k) || 1.2
        const zoom = interieur ? 1 - d * 0.1 * k : 1 + d * 0.16 * k
        p.style.willChange = 'transform, opacity'
        p.style.transform = `translate3d(${(dx * W * 0.62 * k).toFixed(1)}px,${(-dy * H * 0.8 * k).toFixed(1)}px,0) scale(${zoom.toFixed(4)})`
        p.style.opacity = opacite
      }
    }
    document.documentElement.toggleAttribute('data-voyage', bouge)
    if (this.lignes.length)
      this.lignes.forEach((l, i) => {
        const r = hisse((this.monte - 0.55 - i * 0.16) / 1.35)
        const t = r < 1 ? `translateY(${((1 - r) * 112).toFixed(2)}%)` : ''
        if (l.style.transform !== t) l.style.transform = t
      })
  }

  private plans(s: SceneMontee): HTMLElement[] {
    const plans = [...s.el.querySelectorAll<HTMLElement>('[data-k]')]
    return plans.length ? plans : [s.el]
  }

  /** L'heure du jour affichée et la lumière qui va avec. */
  private etatDuJour() {
    const instant = Date.now() + this.decalageVu * HEURE
    const date = new Date(instant)
    const h = date.getHours() + date.getMinutes() / 60 + date.getSeconds() / 3600
    const jour = this.meteo?.soleil.find((s) => new Date(s.lever).toDateString() === date.toDateString())
    const heures = (d: string) => new Date(d).getHours() + new Date(d).getMinutes() / 60
    const reference = heureDeReference(
      h,
      jour ? heures(jour.lever) : LEVER,
      jour ? heures(jour.coucher) : COUCHER,
    )
    return { instant, reference }
  }

  private peindre(): void {
    if (!this.peintre?.pret) return
    const W = window.innerWidth
    const H = window.innerHeight
    const x = this.x.x
    const y = this.y.x
    const { instant, reference } = this.etatDuJour()
    const L = lumiere(reference)
    const A = W / H
    const e = lisse(0, 1, borne(-x))
    const g = lisse(0, 1, borne(x))
    const taille = Math.exp(mix(Math.log(0.052), Math.log(1.25), e))
    const pres = (taille - 0.052) / 1.198
    const b = Math.exp(mix(Math.log(0.05), Math.log(0.33), g))
    const presBouee = (b - 0.05) / 0.28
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

    let heros: Quatre = [0, 0, 1, 1]
    let heroVisible = 0
    if (this.heros && [...this.scenes].some((s) => s.lieu === 'accueil' && s.visible)) {
      const d = Math.hypot(x, y)
      const zoom = 1 + d * 0.16 * 1.15
      const t = this.heros
      const X = (t.l - t.cx) * zoom + t.cx - x * W * 0.62 * 1.15
      const Y = (t.b - t.cy) * zoom + t.cy + y * H * 0.8 * 1.15
      heros = [(X - W / 2) / H, 0.5 - Y / H, (t.w * zoom) / H, (t.h * zoom) / H]
      heroVisible = borne(1.05 - d * 2.2)
    }

    const danger = this.prevision(instant)?.danger ?? this.meteo?.danger.niveau ?? 'inconnu'
    const phase = phaseDeLaLune(instant)
    const eclat = L.lune ? mix(0.3, 1, 0.5 - 0.5 * Math.cos(phase * 2 * Math.PI)) : 1
    const etat: Etat = {
      temps: this.horloge,
      position: [x, y],
      surface: y < -0.001 ? mix(-0.66, 0.56, lisse(-0.02, 1, -y)) : -9,
      filtre: this.filtre,
      voile: borne(this.v.x) * 0.94,
      camera: [
        x * (x > 0 ? 1.32 : 1.12) + borne(y) * (L.azimut - 0.4),
        pitch,
        this.animation === 'cinema' ? this.x.v * -0.018 : 0,
      ],
      lumiere: L,
      couverture: borne(0.42 + (this.mesure('nuages_pct', instant, 45) / 100) * 0.3, 0.42, 0.7),
      vagues: 0.55 + this.mesure('vagues_m', instant, 0.5) * 0.75,
      phase,
      rayon: mix(L.rayon, L.rayon * 1.9, borne(y)),
      miroitement: eclat,
      anneau: borne(y * 1.4 - 0.4) * (1 - borne(this.v.x * 1.6)) * this.recuperation,
      navire: [
        mix(-A / 2 + 0.3, this.kx.x, pres) - Math.max(0, x) * A * 1.05,
        mix(-0.137, this.ky.x, pres) + descente * (1 - pres) + plonge,
        taille,
        x < -0.12 ? 1 : 0,
      ],
      bouee: [
        mix(A / 2 - 0.1, A / 2 - 0.44, presBouee) - Math.min(0, x) * A * 0.9,
        mix(-0.165, -0.225, presBouee) + descente + plonge,
        b,
        borne(1 - Math.max(0, -x) * 2.4),
      ],
      danger: COULEUR_DANGER[danger],
      heros,
      monte: this.naissance ? -(1 - hisse((this.monte - 0.71) / 1.35)) * 0.45 : 0,
      heroVisible,
      ouverture: this.ouverture,
      encre: this.encreHeros,
      but: [
        y < 0 ? mix(0, LAMPE.x, -y) : 0,
        y < 0 ? mix(-0.5, LAMPE.y, lisse(0, 1, -y)) : -0.5,
        0.34 * borne(1 - Math.max(Math.abs(x), Math.max(y, 0) * 2)),
        borne(-y * 1.6),
      ],
    }
    this.peintre.peindre(etat)
  }
}

/** Le monde, unique : le contexte de dessin survit aux changements de page. */
export const monde = new Monde()

// En développement, les captures choisissent l'heure : __monde.regarderHeure(11).
if (import.meta.env.DEV) (window as unknown as { __monde?: Monde }).__monde = monde
