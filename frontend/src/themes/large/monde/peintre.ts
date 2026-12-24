import { bruit } from './bruit'
import { borne, type Couleur, lineaire, type Lumiere } from './lumiere'
import FRAGMENT from './monde.frag?raw'

const SOMMET =
  '#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}'

export type Quatre = [number, number, number, number]

/** Tout ce qu'il faut savoir pour peindre une image du monde. */
export interface Etat {
  temps: number
  position: [number, number]
  surface: number
  filtre: [number, number]
  voile: number
  camera: [number, number, number]
  lumiere: Lumiere
  couverture: number
  vagues: number
  phase: number
  rayon: number
  miroitement: number
  anneau: number
  navire: Quatre
  bouee: Quatre
  danger: Couleur
  heros: Quatre
  monte: number
  heroVisible: number
  ouverture: number
  encre: Couleur
  but: Quatre
}

/** Largeur maximale peinte : au-delà l'œil ne gagne rien, la carte graphique paie. */
const PLAFOND = 1440

/**
 * Le peintre : un seul contexte WebGL2, un triangle, une passe. Il ne décide
 * de rien ; `monde.ts` lui dit quoi peindre et quand.
 */
export class Peintre {
  readonly toile = document.createElement('canvas')
  private gl: WebGL2RenderingContext | null = null
  private u: Record<string, WebGLUniformLocation | null> = {}
  private lettres: WebGLTexture | null = null
  private echelle = 1

  constructor() {
    this.toile.setAttribute('aria-hidden', 'true')
    this.toile.dataset.monde = ''
    this.toile.addEventListener('webglcontextlost', (e) => {
      e.preventDefault()
      this.gl = null
    })
    this.toile.addEventListener('webglcontextrestored', () => this.ouvrir())
  }

  get pret(): boolean {
    return this.gl !== null
  }

  get pixels(): number {
    return this.toile.width * this.toile.height
  }

  /** Vrai si la machine sait peindre le monde ; sinon le thème garde un ciel peint en CSS. */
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
    const programme = gl.createProgram()
    for (const [type, source] of [
      [gl.VERTEX_SHADER, SOMMET],
      [gl.FRAGMENT_SHADER, FRAGMENT],
    ] as const) {
      const s = gl.createShader(type)
      if (!s) return false
      gl.shaderSource(s, source)
      gl.compileShader(s)
      gl.attachShader(programme, s)
    }
    gl.linkProgram(programme)
    if (!gl.getProgramParameter(programme, gl.LINK_STATUS)) {
      console.error('Le monde ne se peint pas :', gl.getProgramInfoLog(programme))
      return false
    }
    gl.useProgram(programme)
    gl.bindVertexArray(gl.createVertexArray())
    const nombre = gl.getProgramParameter(programme, gl.ACTIVE_UNIFORMS) as number
    for (let i = 0; i < nombre; i++) {
      const nom = gl.getActiveUniform(programme, i)?.name
      if (nom) this.u[nom.replace('[0]', '')] = gl.getUniformLocation(programme, nom)
    }

    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, bruit())
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    const fin = gl.getExtension('EXT_texture_filter_anisotropic')
    if (fin) gl.texParameterf(gl.TEXTURE_2D, fin.TEXTURE_MAX_ANISOTROPY_EXT, 4)

    this.lettres = gl.createTexture()
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, this.lettres)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.uniform1i(this.u.uN ?? null, 0)
    gl.uniform1i(this.u.uX ?? null, 1)
    this.gl = gl
    this.taille()
    return true
  }

  taille(): void {
    const gl = this.gl
    if (!gl) return
    const k = Math.min(1, PLAFOND / window.innerWidth) * this.echelle
    this.toile.width = Math.max(1, Math.round(window.innerWidth * k))
    this.toile.height = Math.max(1, Math.round(window.innerHeight * k))
    gl.viewport(0, 0, this.toile.width, this.toile.height)
  }

  /** Une machine qui peine reçoit moins de pixels, jamais moins d'images. */
  qualite(facteur: number): void {
    const avant = this.echelle
    this.echelle = borne(avant * facteur, 0.42, 1)
    if (Math.abs(avant - this.echelle) > 0.02) this.taille()
  }

  /** Les grandes lettres posées sur l'eau, pour leur reflet. */
  ecrire(source: HTMLCanvasElement): void {
    const gl = this.gl
    if (!gl) return
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, this.lettres)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
  }

  peindre(e: Etat): void {
    const gl = this.gl
    if (!gl) return
    const u = (nom: string) => this.u[nom] ?? null
    const l = e.lumiere
    gl.uniform2f(u('uR'), this.toile.width, this.toile.height)
    gl.uniform1f(u('uT'), e.temps)
    gl.uniform2f(u('uP'), ...e.position)
    gl.uniform1f(u('uYl'), e.surface)
    gl.uniform1f(u('uVoile'), e.voile)
    gl.uniform2f(u('uNd'), ...e.filtre)
    gl.uniform4f(u('uCam'), ...e.camera, 0)
    gl.uniform4f(u('uA'), l.nuit, e.couverture, e.vagues, e.phase)
    gl.uniform4f(u('uLune'), e.rayon, l.lune ? 1 : 0, e.miroitement, e.anneau)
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
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  /** Les luminances sombre et claire réellement peintes sous un rectangle de l'écran. */
  lire(r: DOMRect): [number, number] | null {
    const gl = this.gl
    if (!gl) return null
    const { width, height } = this.toile
    const k = width / window.innerWidth
    const x = borne(Math.floor(r.left * k), 0, width - 1)
    const l = Math.round(borne(Math.ceil(r.width * k), 1, width - x))
    const h = Math.round(borne(Math.ceil(r.height * k), 1, height))
    const y = Math.round(borne(height - Math.floor(r.top * k) - h, 0, height - h))
    const octets = new Uint8Array(l * h * 4)
    gl.readPixels(x, y, l, h, gl.RGBA, gl.UNSIGNED_BYTE, octets)
    const luminances: number[] = []
    const pas = Math.max(1, ((l * h) / 700) | 0) * 4
    for (let i = 0; i < octets.length; i += pas)
      luminances.push(
        0.2126 * lineaire(octets[i]! / 255) +
          0.7152 * lineaire(octets[i + 1]! / 255) +
          0.0722 * lineaire(octets[i + 2]! / 255),
      )
    luminances.sort((a, b) => a - b)
    return [
      luminances[Math.floor(luminances.length * 0.06)]!,
      luminances[Math.floor(luminances.length * 0.94)]!,
    ]
  }

  fermer(): void {
    this.gl?.getExtension('WEBGL_lose_context')?.loseContext()
    this.gl = null
    this.toile.remove()
  }
}
