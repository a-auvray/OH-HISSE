/*
 * Où sont vraiment le soleil et la lune, à Ouistreham. Les formules classiques des almanachs (J. Meeus,
 * « Astronomical Algorithms », chapitres 25, 13 et 48), réduites à leurs termes principaux : le soleil est juste à
 * un ou deux centièmes de degré, la part éclairée de la lune à un pour cent près. Du calcul pur, testé.
 */

const RAD = Math.PI / 180
export const OUISTREHAM = { latitude: 49.28, longitude: -0.26 }

/** Les siècles écoulés depuis le 1er janvier 2000 à midi (J2000), l'origine des formules. */
const siecles = (instant: number): number => (instant / 864e5 + 2440587.5 - 2451545) / 36525

export interface Position {
  /** Hauteur du centre au-dessus de l'horizon, en degrés, sans la réfraction. */
  hauteur: number
  /** Déclinaison en degrés : +23,4 au solstice de juin, -23,4 à celui de décembre. */
  declinaison: number
  /** Azimut en degrés depuis le nord : 90 à l'est, 180 au sud, 270 à l'ouest. */
  azimut: number
}

/** La position du soleil dans le ciel. */
export function soleilA(instant: number, { latitude, longitude } = OUISTREHAM): Position {
  const t = siecles(instant)
  // La longitude moyenne et l'anomalie moyenne du soleil, puis l'équation du centre : la Terre va plus vite près du soleil.
  const L = 280.46646 + 36000.76983 * t
  const M = (357.52911 + 35999.05029 * t) * RAD
  const centre =
    (1.914602 - 0.004817 * t) * Math.sin(M) + 0.019993 * Math.sin(2 * M) + 0.000289 * Math.sin(3 * M)
  const l = (L + centre - 0.00569) * RAD
  // De l'écliptique à l'équateur : l'axe de la Terre penche de 23,44°, d'où les saisons.
  const obliquite = (23.439291 - 0.0130042 * t) * RAD
  const declinaison = Math.asin(Math.sin(obliquite) * Math.sin(l))
  const ascension = Math.atan2(Math.cos(obliquite) * Math.sin(l), Math.cos(l))
  // L'heure sidérale dit quelle partie du ciel passe au sud ; l'angle horaire, de combien le soleil l'a dépassé.
  const siderale = (280.46061837 + 360.98564736629 * (t * 36525) + longitude) * RAD
  const H = siderale - ascension
  const phi = latitude * RAD
  const hauteur = Math.asin(
    Math.sin(phi) * Math.sin(declinaison) + Math.cos(phi) * Math.cos(declinaison) * Math.cos(H),
  )
  const azimut = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(declinaison) * Math.cos(phi))
  return {
    hauteur: hauteur / RAD,
    declinaison: declinaison / RAD,
    azimut: (((azimut / RAD + 180) % 360) + 360) % 360,
  }
}

/** Le lever et le coucher : le haut du disque touche l'horizon, relevé par l'air (0,833° sous l'horizon). */
const LEVER_DU_DISQUE = -0.833
const MINUTE = 6e4

/** Le lever et le coucher du soleil le jour (local) de cet instant. */
export function journee(instant: number, lieu = OUISTREHAM): { lever: number; coucher: number } {
  const midi = new Date(instant)
  midi.setHours(12, 0, 0, 0)
  // Midi solaire : on part de midi et on remonte là où le soleil est le plus haut, à la minute près.
  let haut = midi.getTime()
  for (const pas of [60, 10, 1]) {
    let mieux = -Infinity
    const autour = haut
    for (let i = -8; i <= 8; i++) {
      const n = autour + i * pas * MINUTE
      const { hauteur } = soleilA(n, lieu)
      if (hauteur > mieux) {
        mieux = hauteur
        haut = n
      }
    }
  }
  const passage = (sens: 1 | -1): number => {
    let jour = haut
    let nuit = haut + sens * 12 * 60 * MINUTE
    while (Math.abs(nuit - jour) > 1000) {
      const milieu = (jour + nuit) / 2
      if (soleilA(milieu, lieu).hauteur > LEVER_DU_DISQUE) jour = milieu
      else nuit = milieu
    }
    return (jour + nuit) / 2
  }
  return { lever: passage(-1), coucher: passage(1) }
}

/** Où en est la lune : 0 nouvelle, 0,25 premier quartier, 0,5 pleine, 0,75 dernier quartier. */
export function phaseDeLaLune(instant: number): number {
  const t = siecles(instant)
  const D = (297.8501921 + 445267.1114034 * t) * RAD // l'écart moyen de la lune au soleil
  const M = (357.5291092 + 35999.0502909 * t) * RAD // l'anomalie du soleil
  const m = (134.9633964 + 477198.8675055 * t) * RAD // celle de la lune
  // Son orbite est ovale et le soleil la tire : elle a jusqu'à 14 heures d'avance ou de retard sur la moyenne.
  const ecart =
    D / RAD +
    6.289 * Math.sin(m) -
    2.1 * Math.sin(M) +
    1.274 * Math.sin(2 * D - m) +
    0.658 * Math.sin(2 * D) +
    0.214 * Math.sin(2 * m) +
    0.11 * Math.sin(D)
  return (((ecart / 360) % 1) + 1) % 1
}

/**
 * La hauteur du soleil, en degrés, à la part `u` de la journée (0 au lever, 1 au coucher) d'un jour de cette
 * déclinaison. Zéro au lever et au coucher : l'horizon qu'on voit, réfraction comprise.
 */
export function hauteurDansLeJour(declinaison: number, u: number, latitude = OUISTREHAM.latitude): number {
  const [phi, d] = [latitude * RAD, declinaison * RAD]
  const [a, b] = [Math.sin(phi) * Math.sin(d), Math.cos(phi) * Math.cos(d)]
  const demiJour = Math.acos((Math.sin(LEVER_DU_DISQUE * RAD) - a) / b)
  const h = Math.asin(a + b * Math.cos((2 * u - 1) * demiJour)) / RAD
  const midi = 90 - latitude + declinaison
  return h - LEVER_DU_DISQUE * (1 - h / midi)
}
