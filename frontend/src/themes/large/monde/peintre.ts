import { bruit } from './bruit'
import { chargerDessin, dessin, type Genre, paliers } from './dessins'
import { borne, type Couleur, lineaire, type Lumiere } from './lumiere'
import { type Reponse } from './main'
import type { Ombres } from './ombres'

const SOMMET =
  '#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}'

export type Quatre = [number, number, number, number]

/** Tout ce qu'il faut savoir pour peindre une image du monde. */
export interface Etat {
  temps: number
  position: [number, number]
  surface: number
  filtre: [number, number, number]
  voile: number
  camera: [number, number, number]
  lumiere: Lumiere
  couverture: number
  vagues: number
  phase: number
  /** Le soleil ou la lune à l'écran : position, rayon (0 : derrière soi). */
  astre: [number, number, number]
  miroitement: number
  navire: Quatre
  bouee: Quatre
  danger: Couleur
  heros: Quatre
  monte: number
  heroVisible: number
  ouverture: number
  encre: Couleur
  but: Quatre
  /** Pluie, neige, brume, éclair. */
  meteo: Quatre
  /** Marée (0 basse, 1 pleine), vent (0 à 1), lampe de l'objectif allumée. */
  ambiance: [number, number, number]
  /** Le pavillon hissé au grand mât, à la couleur de la séance ; 0 en dernier : pas de pavillon. */
  pavillon: Quatre
  /** Ce que la main fait au monde (main.ts). */
  reponse: Reponse
  /** La lune des pages du soir : place à l'écran, rayon, force ; et son éclat. */
  soir: [...Quatre, number]
  /** L'ombre des textes sur le monde ; null : la lumière nue, celle qu'on mesure. */
  ombres: Ombres | null
  /** La tempête seulement : azimut, graine, trait et lueur de la foudre ; œil, rafale, phare, houle ; et les vagues. */
  tempete: { foudre: Quatre; mer: Quatre; flotte: Quatre; houle: Float32Array } | null
}

/** Les luminances peintes à l'écran, en petit : de quoi choisir l'encre d'un texte. */
export interface Carte {
  l: Float32Array
  largeur: number
  hauteur: number
}

/** Largeur peinte au départ : une bonne carte monte ensuite jusqu'à la définition de l'écran. */
const DEPART = 1440
const LARGEUR_MAX = 2560
/** Au-delà, l'image commence à peser ; en deçà de la moitié, il reste de la place. */
const BUDGET_MS = 7.5
const LARGEUR_SONDE = 360

/** Le temps qu'une version plus complète du dessin met à remplacer la première, en ms. */
const RELAIS = 420

type Reglages = Record<string, WebGLUniformLocation | null>
interface Dessin {
  programme: WebGLProgram
  u: Reglages
}
/** Les versions d'un dessin : celle qu'on montre, celle d'avant pendant le relais. */
interface Versions {
  niveau: number
  actuel: Dessin | null
  avant: Dessin | null
  depuis: number
}

type ChronoGL = { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number }

/**
 * Le peintre : un seul contexte WebGL2, un triangle, une passe (deux le temps d'un fondu). Il ne décide
 * de rien ; `monde.ts` lui dit quoi peindre et quand.
 */
export class Peintre {
  readonly toile = document.createElement('canvas')
  private gl: WebGL2RenderingContext | null = null
  /** La carte est prête, mais n'a pas encore de dessin à montrer. */
  private atelier: WebGL2RenderingContext | null = null
  private versions = new Map<Genre, Versions>()
  /** Vrai : un dessin plus complet remplace l'autre en fondu ; faux : d'un coup. */
  fondu = true
  private lettres: WebGLTexture | null = null
  private pochoirs: WebGLTexture | null = null
  private sonde: { image: WebGLFramebuffer; tampon: WebGLBuffer; largeur: number; hauteur: number } | null =
    null
  private sondage = false
  /** Ce que la machine sait peindre, et la largeur de la fenêtre où on l'a appris. */
  private largeur = DEPART
  private apprise = 0
  private ferme = false
  private chrono: ChronoGL | null = null
  private question: WebGLQuery | null = null
  private images = 0
  private mesures: number[] = []
  private readonly quandPret: (premier: boolean) => void

  /**
   * `quandPret` : un dessin de plus est prêt ; `premier` : la machine sait peindre, ou sait de nouveau.
   * `quandPerdu` : la carte graphique a repris la main ; à `quandRendu`, il faut redemander les dessins.
   */
  constructor(
    quandPret: (premier: boolean) => void,
    quandPerdu: () => void,
    quandRendu: () => void = () => {},
  ) {
    this.quandPret = quandPret
    this.toile.setAttribute('aria-hidden', 'true')
    this.toile.dataset.monde = ''
    this.toile.addEventListener('webglcontextlost', (e) => {
      e.preventDefault()
      this.gl = this.atelier = null
      this.versions.clear()
      this.sonde = null
      this.sondage = false
      this.question = null
      if (!this.ferme) quandPerdu()
    })
    this.toile.addEventListener('webglcontextrestored', () => {
      if (!this.ferme && this.ouvrir()) quandRendu()
    })
  }

  get pret(): boolean {
    return this.gl !== null
  }

  /** Ouvre la carte graphique. Faux si la machine ne sait pas. Rien n'est peint avant `preparer`. */
  ouvrir(): boolean {
    let gl: WebGL2RenderingContext | null = null
    try {
      gl = this.toile.getContext('webgl2', {
        antialias: false,
        alpha: false,
        depth: false,
        stencil: false,
        powerPreference: 'high-performance',
      })
    } catch {
      return false
    }
    if (!gl) return false
    this.atelier = gl
    // Demandée tout de suite : sans elle, attendre un dessin bloquerait la page.
    gl.getExtension('KHR_parallel_shader_compile')
    return true
  }

  /** Vrai si ce dessin peut être montré, au moins dans sa première version. */
  sait(genre: Genre): boolean {
    return this.gl !== null && !!this.versions.get(genre)?.actuel
  }

  /** Un dessin prend le relais d'un autre : il faut des images pour que le fondu se voie. */
  get enRelais(): boolean {
    for (const v of this.versions.values()) if (v.avant) return true
    return false
  }

  /**
   * Prépare un dessin. Toutes ses versions partent ensemble, chacune sur son fil : la plus légère, faite pour le lieu
   * d'arrivée, est là en un tiers de seconde, la complète en deux. La page reste vive, un ciel en dégradé tient la
   * place, et `quandPret` prévient. Sans effet si c'est déjà fait ou en route.
   */
  async preparer(genre: Genre, lieu: string, nuit: boolean): Promise<void> {
    const gl = this.atelier
    if (!gl || this.versions.has(genre)) return
    const versions: Versions = { niveau: -1, actuel: null, avant: null, depuis: 0 }
    this.versions.set(genre, versions)
    let tempete: string | null
    try {
      tempete = await chargerDessin(genre)
    } catch {
      this.versions.delete(genre)
      return
    }
    // Si la machine peint déjà, on ne montre pas un monde incomplet : la dernière étape d'arrivée suffit.
    const etapes = this.gl ? paliers(lieu, nuit).slice(-2) : paliers(lieu, nuit)
    etapes.forEach((morceaux, niveau) => {
      this.compiler(gl, dessin(morceaux, tempete), (programme) => {
        if (this.atelier !== gl || this.ferme) return
        if (niveau > versions.niveau) this.recevoir(gl, versions, niveau, programme)
        else gl.deleteProgram(programme)
      })
    })
  }

  private compiler(gl: WebGL2RenderingContext, source: string, suite: (p: WebGLProgram) => void): void {
    const programme = gl.createProgram()
    for (const [type, texte] of [
      [gl.VERTEX_SHADER, SOMMET],
      [gl.FRAGMENT_SHADER, source],
    ] as const) {
      const s = gl.createShader(type)
      if (!s) return
      gl.shaderSource(s, texte)
      gl.compileShader(s)
      gl.attachShader(programme, s)
    }
    gl.linkProgram(programme)
    const ailleurs = gl.getExtension('KHR_parallel_shader_compile')
    const attendre = () => {
      if (this.ferme || gl.isContextLost()) return
      if (ailleurs && !gl.getProgramParameter(programme, ailleurs.COMPLETION_STATUS_KHR)) {
        setTimeout(attendre, 8)
        return
      }
      if (gl.getProgramParameter(programme, gl.LINK_STATUS)) {
        suite(programme)
        return
      }
      const journaux = gl.getAttachedShaders(programme)?.map((s) => gl.getShaderInfoLog(s)) ?? []
      console.error('Le monde ne se peint pas :', gl.getProgramInfoLog(programme), ...journaux)
    }
    setTimeout(attendre, 0)
  }

  /** Un dessin de plus est prêt : il se montre, en fondu s'il en remplace un autre. */
  private recevoir(gl: WebGL2RenderingContext, v: Versions, niveau: number, programme: WebGLProgram): void {
    gl.useProgram(programme)
    const u: Reglages = {}
    const nombre = gl.getProgramParameter(programme, gl.ACTIVE_UNIFORMS) as number
    for (let i = 0; i < nombre; i++) {
      const nom = gl.getActiveUniform(programme, i)?.name
      if (nom) u[nom.replace('[0]', '')] = gl.getUniformLocation(programme, nom)
    }
    gl.uniform1i(u.uPe ?? null, 3)
    gl.uniform1i(u.uN ?? null, 0)
    gl.uniform1i(u.uX ?? null, 1)
    const premier = this.gl === null
    if (premier) this.garnir(gl)
    if (v.avant) gl.deleteProgram(v.avant.programme)
    v.avant = v.actuel
    v.actuel = { programme, u }
    v.niveau = niveau
    v.depuis = performance.now()
    this.quandPret(premier)
  }

  /** Ce que tous les dessins partagent : le bruit, les grandes lettres, les pochoirs. */
  private garnir(gl: WebGL2RenderingContext): void {
    gl.bindVertexArray(gl.createVertexArray())
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, bruit())
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    const fin = gl.getExtension('EXT_texture_filter_anisotropic')
    if (fin) gl.texParameterf(gl.TEXTURE_2D, fin.TEXTURE_MAX_ANISOTROPY_EXT, 4)
    const vide = (unite: number) => {
      const texture = gl.createTexture()
      gl.activeTexture(unite)
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      return texture
    }
    this.lettres = vide(gl.TEXTURE1)
    this.pochoirs = vide(gl.TEXTURE3)
    gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA)
    this.chrono = gl.getExtension('EXT_disjoint_timer_query_webgl2') as ChronoGL | null
    this.gl = gl
    this.taille()
  }

  /** Cale l'image sur la fenêtre. */
  taille(): void {
    const gl = this.gl
    if (!gl) return
    // Une petite fenêtre n'apprend rien d'une grande : agrandie, elle repart au moins du départ.
    if (this.apprise && window.innerWidth > this.apprise) {
      this.largeur = Math.max(this.largeur, DEPART)
      this.apprise = 0
    }
    const ecran = window.innerWidth * (window.devicePixelRatio || 1)
    const k = Math.min(ecran, this.largeur, LARGEUR_MAX) / window.innerWidth
    const l = Math.max(1, Math.round(window.innerWidth * k))
    const h = Math.max(1, Math.round(window.innerHeight * k))
    if (this.toile.width === l && this.toile.height === h) return
    this.toile.width = l
    this.toile.height = h
  }

  /** Une machine qui peine reçoit moins de pixels, jamais moins d'images ; une bonne carte en reçoit plus. */
  qualite(facteur: number): void {
    const ecran = Math.min(window.innerWidth * (window.devicePixelRatio || 1), LARGEUR_MAX)
    // Déjà à la définition de l'écran : la fenêtre ne doit pas rogner ce que la machine sait faire.
    if (facteur >= 1 && this.largeur >= ecran) return
    const avant = Math.min(this.largeur, ecran)
    this.largeur = borne(avant * facteur, Math.min(ecran, 620), LARGEUR_MAX)
    this.apprise = window.innerWidth
  }

  /** Vrai si la carte dit elle-même le temps qu'elle passe : inutile alors de le deviner aux images perdues. */
  get chronometre(): boolean {
    return this.chrono !== null
  }

  /** Les grandes lettres posées sur l'eau, pour leur reflet. */
  ecrire(source: HTMLCanvasElement): void {
    const gl = this.gl
    if (!gl) return
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, this.lettres)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
  }

  /** Ce qui est peint au pochoir sur la coque (coque.ts). */
  peindreCoque(source: HTMLCanvasElement): void {
    const gl = this.gl
    if (!gl) return
    gl.activeTexture(gl.TEXTURE3)
    gl.bindTexture(gl.TEXTURE_2D, this.pochoirs)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.generateMipmap(gl.TEXTURE_2D)
  }

  /** Peint une image. `opacite` : posée par-dessus celle qui vient d'être peinte, pour passer d'un ciel à l'autre. */
  peindre(e: Etat, genre: Genre = 'calme', opacite = 1): void {
    const gl = this.gl
    const v = this.versions.get(genre)
    if (!gl || !v?.actuel) return
    // La toile change de taille juste avant d'être repeinte : jamais d'image vide entre les deux.
    this.taille()
    const relais = v.avant && this.fondu ? borne((performance.now() - v.depuis) / RELAIS) : 1
    if (v.avant && relais >= 1) {
      gl.deleteProgram(v.avant.programme)
      v.avant = null
    }
    if (v.avant) this.passe(gl, v.avant, e, opacite)
    this.passe(gl, v.actuel, e, opacite * relais, relais === 1 && opacite === 1)
  }

  private passe(gl: WebGL2RenderingContext, d: Dessin, e: Etat, opacite: number, chronometrer = false): void {
    if (opacite < 1) {
      gl.enable(gl.BLEND)
      gl.blendColor(0, 0, 0, opacite)
    }
    this.regler(gl, d, e, this.toile.width, this.toile.height)
    const mesure = chronometrer ? this.commencerMesure(gl) : null
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    if (mesure) gl.endQuery(mesure.TIME_ELAPSED_EXT)
    if (opacite < 1) gl.disable(gl.BLEND)
  }

  private regler(gl: WebGL2RenderingContext, d: Dessin, e: Etat, largeur: number, hauteur: number): void {
    gl.useProgram(d.programme)
    const u = (nom: string) => d.u[nom] ?? null
    const l = e.lumiere
    gl.viewport(0, 0, largeur, hauteur)
    gl.uniform2f(u('uR'), largeur, hauteur)
    gl.uniform1f(u('uT'), e.temps)
    gl.uniform2f(u('uP'), ...e.position)
    gl.uniform1f(u('uYl'), e.surface)
    gl.uniform1f(u('uVoile'), e.voile)
    gl.uniform3f(u('uNd'), ...e.filtre)
    gl.uniform4f(u('uCam'), ...e.camera, 0)
    gl.uniform4f(u('uA'), l.nuit, e.couverture, e.vagues, e.phase)
    gl.uniform3f(u('uLune'), l.rayon, l.lune ? 1 : 0, e.miroitement)
    gl.uniform3f(u('uAs'), ...e.astre)
    gl.uniform3fv(u('uC'), l.couleurs.flat())
    gl.uniform3fv(u('uS'), l.direction)
    gl.uniform3fv(u('uSc'), l.teinte)
    gl.uniform4fv(u('uShip'), e.navire)
    gl.uniform4fv(u('uBuoy'), e.bouee)
    gl.uniform3fv(u('uDg'), e.danger)
    gl.uniform4fv(u('uHero'), e.heros)
    gl.uniform4f(u('uHp'), e.monte, e.heroVisible, e.ouverture, l.lampes)
    gl.uniform3fv(u('uInk'), e.encre)
    gl.uniform4fv(u('uGoal'), e.but)
    gl.uniform4fv(u('uMt'), e.meteo)
    gl.uniform3f(u('uMa'), ...e.ambiance)
    gl.uniform4fv(u('uPav'), e.pavillon)
    const r = e.reponse
    gl.uniform4fv(u('uMain'), r.main)
    gl.uniform3i(u('uNb'), ...r.nombres)
    gl.uniform3fv(u('uBal'), r.balance)
    // Au repos il n'y a rien à dire : ni sillage, ni ronds, ni bulles.
    if (r.nombres[0]) gl.uniform4fv(u('uSi'), r.sillage)
    if (r.nombres[1]) {
      gl.uniform4fv(u('uRo'), r.ronds)
      gl.uniform1fv(u('uVa'), r.vagues)
    }
    if (r.nombres[2]) gl.uniform4fv(u('uBu'), r.bulles)
    const [sx, sy, sr, sf, se] = e.soir
    gl.uniform4f(u('uNu'), sx, sy, sr, sf)
    gl.uniform1f(u('uNe'), se)
    gl.uniform1i(u('uNo'), e.ombres?.nombre ?? 0)
    if (e.ombres?.nombre) {
      gl.uniform4fv(u('uOm'), e.ombres.places)
      gl.uniform1fv(u('uOf'), e.ombres.forces)
    }
    if (e.tempete) {
      gl.uniform4fv(u('uFo'), e.tempete.foudre)
      gl.uniform4fv(u('uHo'), e.tempete.mer)
      gl.uniform4fv(u('uGe'), e.tempete.flotte)
      gl.uniform4fv(u('uOn'), e.tempete.houle)
    }
  }

  /** Une image sur vingt est chronométrée par la carte ; la définition suit, jamais à chaque image. */
  private commencerMesure(gl: WebGL2RenderingContext): ChronoGL | null {
    const chrono = this.chrono
    if (!chrono) return null
    if (this.question) {
      if (!gl.getQueryParameter(this.question, gl.QUERY_RESULT_AVAILABLE)) return null
      const fausse = gl.getParameter(chrono.GPU_DISJOINT_EXT) as boolean
      const ms = (gl.getQueryParameter(this.question, gl.QUERY_RESULT) as number) / 1e6
      gl.deleteQuery(this.question)
      this.question = null
      if (!fausse && ms > 0) this.mesures.push(ms)
      if (this.mesures.length >= 5) {
        const mediane = this.mesures.sort((a, b) => a - b)[2]!
        this.mesures = []
        if (mediane > BUDGET_MS * 1.35) this.qualite(Math.max(0.7, Math.sqrt(BUDGET_MS / mediane)))
        else if (mediane < BUDGET_MS * 0.24) this.qualite(1.34)
        return null
      }
    }
    if (++this.images % (this.images < 90 ? 7 : 20) !== 0) return null
    this.question = gl.createQuery()
    if (this.question) gl.beginQuery(chrono.TIME_ELAPSED_EXT, this.question)
    return this.question ? chrono : null
  }

  /**
   * Peint l'image en petit, à part, et rend ses luminances une ou deux images plus tard (faux : occupé) : lire la toile
   * elle-même obligerait la carte à s'arrêter.
   */
  sonder(e: Etat, suite: (carte: Carte) => void, genre: Genre = 'calme'): boolean {
    const gl = this.gl
    const d = this.versions.get(genre)?.actuel
    if (!gl || !d || this.sondage) return false
    const largeur = LARGEUR_SONDE
    const hauteur = Math.max(1, Math.round((largeur * window.innerHeight) / window.innerWidth))
    if (!this.sonde || this.sonde.hauteur !== hauteur) {
      gl.activeTexture(gl.TEXTURE2)
      const texture = gl.createTexture()
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, largeur, hauteur, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
      const image = gl.createFramebuffer()
      gl.bindFramebuffer(gl.FRAMEBUFFER, image)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
      const tampon = gl.createBuffer()
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, tampon)
      gl.bufferData(gl.PIXEL_PACK_BUFFER, largeur * hauteur * 4, gl.STREAM_READ)
      this.sonde = { image, tampon, largeur, hauteur }
    }
    const { image, tampon } = this.sonde
    gl.bindFramebuffer(gl.FRAMEBUFFER, image)
    this.regler(gl, d, e, largeur, hauteur)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, tampon)
    gl.readPixels(0, 0, largeur, hauteur, gl.RGBA, gl.UNSIGNED_BYTE, 0)
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    const barriere = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    gl.flush()
    if (!barriere) return false
    this.sondage = true
    let essais = 0
    const attendre = () => {
      if (!this.sondage || this.gl !== gl || this.ferme) return
      if (gl.clientWaitSync(barriere, 0, 0) === gl.TIMEOUT_EXPIRED && ++essais < 60) {
        setTimeout(attendre, 8)
        return
      }
      gl.deleteSync(barriere)
      const octets = new Uint8Array(largeur * hauteur * 4)
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, tampon)
      gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, octets)
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
      this.sondage = false
      const l = new Float32Array(largeur * hauteur)
      for (let y = 0; y < hauteur; y++)
        for (let x = 0; x < largeur; x++) {
          const i = ((hauteur - 1 - y) * largeur + x) * 4
          l[y * largeur + x] =
            0.2126 * LINEAIRE[octets[i]!]! +
            0.7152 * LINEAIRE[octets[i + 1]!]! +
            0.0722 * LINEAIRE[octets[i + 2]!]!
        }
      suite({ l, largeur, hauteur })
    }
    setTimeout(attendre, 8)
    return true
  }

  fermer(): void {
    this.ferme = true
    this.atelier?.getExtension('WEBGL_lose_context')?.loseContext()
    this.gl = this.atelier = null
    this.toile.remove()
  }
}

const LINEAIRE = Float32Array.from({ length: 256 }, (_, i) => lineaire(i / 255))
