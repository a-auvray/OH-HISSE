import { borne, mix } from './lumiere'

/**
 * La seule matière première du monde : une petite texture de bruit qui se
 * répète sans couture. Nuages, vagues, tôles et reflets en sont tous tirés.
 * R : grand relief ; V, B : pente ; A : grain fin.
 */
export function bruit(n = 256): Uint8Array {
  const p = new Uint8Array(512)
  let graine = 7
  const alea = () => (graine = (graine * 16807) % 2147483647) / 2147483647
  const gx = new Float32Array(256)
  const gy = new Float32Array(256)
  for (let i = 0; i < 256; i++) {
    p[i] = i
    const a = alea() * 6.2832
    gx[i] = Math.cos(a)
    gy[i] = Math.sin(a)
  }
  for (let i = 255; i > 0; i--) {
    const j = (alea() * (i + 1)) | 0
    const t = p[i]!
    p[i] = p[j]!
    p[j] = t
  }
  for (let i = 0; i < 256; i++) p[i + 256] = p[i]!

  const perlin = (x: number, y: number, periode: number, s: number) => {
    const X = Math.floor(x)
    const Y = Math.floor(y)
    const fx = x - X
    const fy = y - Y
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10)
    const v = fy * fy * fy * (fy * (fy * 6 - 15) + 10)
    const d = (i: number, j: number) => {
      const q = p[p[((X + i) % periode) + s]! + ((Y + j) % periode)]!
      return gx[q]! * (fx - i) + gy[q]! * (fy - j)
    }
    return mix(mix(d(0, 0), d(1, 0), u), mix(d(0, 1), d(1, 1), u), v)
  }
  const nappe = (base: number, octaves: number, s: number, gain: number) => {
    const champ = new Float32Array(n * n)
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        let a = 1
        let t = 0
        let m = 0
        let periode = base
        for (let i = 0; i < octaves; i++) {
          t += a * perlin((x / n) * periode, (y / n) * periode, periode, s + i * 31)
          m += a
          a *= gain
          periode *= 2
        }
        champ[y * n + x] = t / m
      }
    return champ
  }
  const etale = (champ: Float32Array) => {
    let min = Infinity
    let max = -Infinity
    for (const v of champ) {
      min = Math.min(min, v)
      max = Math.max(max, v)
    }
    for (let i = 0; i < champ.length; i++) champ[i] = (champ[i]! - min) / (max - min)
    return champ
  }

  const relief = etale(nappe(4, 5, 3, 0.52))
  const grain = etale(nappe(16, 3, 90, 0.6))
  const houle = nappe(5, 4, 140, 0.5)
  const image = new Uint8Array(n * n * 4)
  const pente = 9
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = y * n + x
      const w = (a: number, b: number) => houle[((b + n) % n) * n + ((a + n) % n)]!
      image[i * 4] = relief[i]! * 255
      image[i * 4 + 1] = borne(0.5 + (w(x + 1, y) - w(x - 1, y)) * pente) * 255
      image[i * 4 + 2] = borne(0.5 + (w(x, y + 1) - w(x, y - 1)) * pente) * 255
      image[i * 4 + 3] = grain[i]! * 255
    }
  return image
}
