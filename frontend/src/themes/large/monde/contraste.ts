import { borne, lisse, mix } from './lumiere'
import type { Carte } from './peintre'

/** Ce qu'on assombrit : le haut, le bas, le milieu. */
export type Filtre = [number, number, number]
/** Le contraste de l'encre claire, puis celui de l'encre sombre. */
export type Paire = [number, number]

/** Luminances de l'encre claire (voile) et de l'encre sombre. */
const CLAIR = 0.888
const SOMBRE = 0.0062

/** Ce que le filtre laisse passer à cette hauteur (monde.frag) : `p` vaut 0,5 en haut et -0,5 en bas. */
const reste = (p: number, [haut, bas, milieu]: Filtre): number =>
  1 - mix(milieu * lisse(-0.135, -0.09, p), haut, lisse(0.06, 0.36, p)) - bas * (1 - lisse(-0.38, -0.2, p))

/**
 * La valeur qui serait à la place `k` si `t` était trié, de 0 à `fin` compris. Deux valeurs suffisent ici : tout
 * trier coûtait trois fois plus. Ce qui précède `k` lui est ensuite inférieur ou égal.
 */
export function auRang(t: Float32Array, k: number, fin: number): number {
  let debut = 0
  while (debut < fin) {
    const pivot = t[(debut + fin) >> 1]!
    let i = debut
    let j = fin
    while (i <= j) {
      while (t[i]! < pivot) i++
      while (t[j]! > pivot) j--
      if (i <= j) {
        const v = t[i]!
        t[i++] = t[j]!
        t[j--] = v
      }
    }
    if (k <= j) fin = j
    else if (k >= i) debut = i
    else break
  }
  return t[k]!
}

interface Fond {
  points: Float32Array
  /** La hauteur de chaque rangée de points. */
  rangees: number[]
  colonnes: number
}

/**
 * Le contraste des deux encres sur un rectangle de la fenêtre, filtre compris. Les points d'un rectangle ne sont
 * relevés qu'une fois : on l'interroge pour des dizaines de filtres, pendant le voyage.
 */
export function lecteur({ l, largeur, hauteur }: Carte, W: number, H: number) {
  const fonds = new Map<DOMRect, Fond>()
  let valeurs = new Float32Array(512)

  const relever = (r: DOMRect): Fond => {
    const x0 = borne(Math.floor((r.left / W) * largeur), 0, largeur - 1)
    const x1 = borne(Math.ceil((r.right / W) * largeur), x0 + 1, largeur)
    const y0 = borne(Math.floor((r.top / H) * hauteur), 0, hauteur - 1)
    const y1 = borne(Math.ceil((r.bottom / H) * hauteur), y0 + 1, hauteur)
    // Quelques centaines de points suffisent à juger un fond.
    const pas = Math.max(1, Math.round(Math.sqrt(((x1 - x0) * (y1 - y0)) / 400)))
    const colonnes = Math.ceil((x1 - x0) / pas)
    const rangees: number[] = []
    const points = new Float32Array(colonnes * Math.ceil((y1 - y0) / pas))
    let n = 0
    for (let y = y0; y < y1; y += pas) {
      rangees.push(0.5 - (y + 0.5) / hauteur)
      for (let x = x0; x < x1; x += pas) points[n++] = l[y * largeur + x]!
    }
    return { points, rangees, colonnes }
  }

  return (r: DOMRect, filtre: Filtre, bords = 0.06): Paire => {
    let fond = fonds.get(r)
    if (!fond) fonds.set(r, (fond = relever(r)))
    const { points, rangees, colonnes } = fond
    const total = points.length
    if (valeurs.length < total) valeurs = new Float32Array(total)
    let n = 0
    for (const p of rangees) {
      const f = reste(p, filtre)
      for (let x = 0; x < colonnes; x++, n++) valeurs[n] = points[n]! * f
    }
    const k = Math.floor(total * (1 - bords))
    const clair = auRang(valeurs, k, total - 1)
    const sombre = auRang(valeurs, Math.floor(total * bords), k)
    return [(CLAIR + 0.05) / (clair + 0.05), (sombre + 0.05) / (SOMBRE + 0.05)]
  }
}

/**
 * Le filtre le plus léger qui rend tout lisible ; à défaut, celui qui s'en approche le plus. `juger(filtre, seuil)`
 * donne la note du texte le moins lisible ; elle peut s'arrêter dès qu'un texte ne dépasse pas `seuil`.
 */
export function chercherFiltre(
  filtres: readonly Filtre[],
  juger: (f: Filtre, seuil: number) => number,
): Filtre {
  let mieux = -1
  let choisi = filtres[0]!
  for (const f of filtres) {
    const seuil = mieux + 0.012
    const pire = juger(f, Math.min(seuil, 1))
    if (pire > seuil) {
      mieux = pire
      choisi = f
    }
    if (pire > 1) break
  }
  return choisi
}
