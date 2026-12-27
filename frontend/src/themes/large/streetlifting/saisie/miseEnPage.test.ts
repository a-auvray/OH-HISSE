import { describe, expect, it } from 'vitest'

import { graduations, largeurDe, type Morceau, resserrer } from './miseEnPage'

const mot = (texte: string, taille = 1): Morceau => ({ cle: texte, texte, taille, apres: 0.25 })

describe('la mise en page de la phrase', () => {
  it('resserre une phrase trop longue, et laisse les autres', () => {
    const phrase = [mot('Force', 0.5), mot('traction', 0.5), mot('+20'), mot('puis 3 plus légères', 0.32)]
    const corps = resserrer(phrase, 200, 0.5, 600)
    expect(corps).toBeLessThan(200)
    expect(largeurDe(phrase, corps, 0.5)).toBeLessThanOrEqual(600)
    expect(resserrer(phrase, 200, 0.5, 5000)).toBe(200)
  })

  it('gradue autour de la valeur', () => {
    expect(graduations('series', 4)).toHaveLength(10)
    expect(graduations('series', 16)).toContain(16)
    expect(graduations('reps', 30)).toContain(30)
    expect(graduations('lest', 82.5)).toContain(82.5)
  })
})
