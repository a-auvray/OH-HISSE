import { describe, expect, it } from 'vitest'

import { lireConsigne } from './consigne'

describe('Lire une consigne importée', () => {
  it('range les morceaux séparés par des barres, sans en perdre un', () => {
    expect(
      lireConsigne(
        "5 — Lun. 21 déc. | Salle | LOURD pronation : 3 clusters de 3×1 @ 32,5 kg, puis 1 single @ 37,5 kg (porte d'entrée)",
      ),
    ).toEqual({
      quand: 'Lun. 21 déc.',
      lieu: 'Salle',
      intention: 'Lourd pronation',
      travail: '3 clusters de 3×1 à 32,5 kg, puis 1 single à 37,5 kg (porte d’entrée)',
    })
  })

  it('garde les sigles et une date qui commence par un nombre', () => {
    expect(lireConsigne('4 — 14-20 déc. | Pologne | VOLUME PDC supination : 3×6, sans lest')).toMatchObject({
      quand: '14-20 déc.',
      intention: 'Volume PDC supination',
    })
    expect(lireConsigne('8 — Sam. 2 janv. | Salle | TEST 1RM : montée 30x3, 37.5')).toMatchObject({
      intention: 'Test 1RM',
      travail: 'montée 30×3, 37.5',
    })
  })

  it.each(['Traction 5×3 RPE 8', 'Salle | léger', 'A | B | C | D', ' | Salle | Lourd : 3×1'])(
    'rend entier ce qui est écrit autrement : %s',
    (texte) => {
      expect(lireConsigne(texte)).toEqual({ quand: null, lieu: null, intention: null, travail: texte.trim() })
    },
  )

  it('ne prend pas un deux-points absent pour une intention', () => {
    expect(lireConsigne('1 — Lundi | Maison | Repos actif')).toMatchObject({
      intention: null,
      travail: 'Repos actif',
    })
  })
})
