import { describe, expect, it } from 'vitest'

import { auRang, chercherFiltre, type Filtre, lecteur } from './contraste'

const cadre = (left: number, top: number, width: number, height: number) =>
  ({ left, top, width, height, right: left + width, bottom: top + height }) as DOMRect
const carte = (lumiere: (x: number, y: number) => number) => {
  const [largeur, hauteur] = [96, 54]
  const l = new Float32Array(largeur * hauteur)
  for (let y = 0; y < hauteur; y++) for (let x = 0; x < largeur; x++) l[y * largeur + x] = lumiere(x, y)
  return { l, largeur, hauteur }
}
const RIEN: Filtre = [0, 0, 0]

describe('lecteur', () => {
  it('sur un fond noir l’encre claire se lit, sur un fond blanc l’encre sombre', () => {
    const [clair, sombre] = lecteur(
      carte(() => 0),
      1920,
      1080,
    )(cadre(100, 100, 400, 80), RIEN)
    expect(clair).toBeGreaterThan(15)
    expect(sombre).toBeLessThan(1)
    const [a, b] = lecteur(
      carte(() => 1),
      1920,
      1080,
    )(cadre(100, 100, 400, 80), RIEN)
    expect(a).toBeLessThan(1)
    expect(b).toBeGreaterThan(15)
  })

  it('juge l’encre claire sur ce qui brille, la sombre sur ce qui est noir', () => {
    const lire = lecteur(
      carte((x) => (x < 48 ? 0 : 1)),
      1920,
      1080,
    )
    const [clair, sombre] = lire(cadre(0, 0, 1920, 400), RIEN)
    expect(clair).toBeLessThan(1)
    expect(sombre).toBeLessThan(1)
  })

  it('tient compte du filtre, et rend la même chose quand on le redemande', () => {
    const lire = lecteur(
      carte((x, y) => ((x * 7 + y * 13) % 50) / 50),
      1920,
      1080,
    )
    const haut = cadre(200, 20, 600, 90)
    const avant = lire(haut, RIEN)
    expect(lire(haut, [0.5, 0, 0])[0]).toBeGreaterThan(avant[0] * 1.3)
    expect(lire(haut, RIEN)).toEqual(avant)
  })
})

it('auRang trouve la même valeur qu’un tri, même avec des égalités', () => {
  for (const n of [1, 2, 3, 40, 401])
    for (const valeurs of [1, 5, 1000]) {
      const t = Float32Array.from({ length: n }, (_, i) => ((i * 7919) % 1013) % valeurs)
      const trie = t.slice().sort()
      const haut = Math.floor(n * 0.94)
      const bas = Math.floor(n * 0.06)
      const copie = t.slice()
      expect(auRang(copie, haut, n - 1)).toBe(trie[haut])
      expect(auRang(copie, bas, haut)).toBe(trie[bas])
    }
})

describe('chercherFiltre', () => {
  const filtres = Array.from({ length: 30 }, (_, i): Filtre => [i / 30, 0, 0])
  /** La règle, sans s'arrêter en route. */
  const naif = (note: (f: Filtre) => number) => {
    let [mieux, choisi] = [-1, filtres[0]!]
    for (const f of filtres) {
      const pire = note(f)
      if (pire > mieux + 0.012) [mieux, choisi] = [pire, f]
      if (pire > 1) break
    }
    return choisi
  }

  it('donne le même filtre en s’arrêtant au premier texte qui recale', () => {
    let graine = 7
    const hasard = () => (graine = (graine * 16807) % 2147483647) / 2147483647
    for (let essai = 0; essai < 300; essai++) {
      const textes = Array.from({ length: 6 }, () => filtres.map(() => 0.4 + hasard() * 0.9))
      const note = (f: Filtre, t: number[]) => t[filtres.indexOf(f)]!
      const vite = chercherFiltre(filtres, (f, seuil) => {
        let pire = Infinity
        for (const t of textes) {
          pire = Math.min(pire, note(f, t))
          if (pire <= seuil) return pire
        }
        return pire
      })
      expect(vite).toBe(naif((f) => Math.min(...textes.map((t) => note(f, t)))))
    }
  })
})
