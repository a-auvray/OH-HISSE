import { describe, expect, it } from 'vitest'

import { lireBlocJson } from './blocJson'

const BLOC = { nom: 'Force', type: 'force', cycles: 2, seances: [{ nom: 'A', exercices: [] }] }
const TEXTE = JSON.stringify(BLOC, null, 2)

function valeur(texte: string): unknown {
  const lecture = lireBlocJson(texte)
  if (!lecture.ok) throw new Error(lecture.message)
  return lecture.valeur
}

describe('lireBlocJson', () => {
  it('lit un JSON propre tel quel', () => {
    expect(valeur(TEXTE)).toEqual(BLOC)
  })

  it('ignore l’octet d’ordre (BOM) des fichiers enregistrés sous Windows', () => {
    expect(valeur('﻿' + TEXTE)).toEqual(BLOC)
  })

  it('lit un bloc collé depuis une conversation, entre ```json et ```', () => {
    expect(valeur('Voici ton bloc :\n```json\n' + TEXTE + '\n```\nBonne séance !')).toEqual(BLOC)
  })

  it('lit un bloc entouré de phrases, sans balises', () => {
    expect(valeur('Voilà le programme ' + TEXTE + ' à importer.')).toEqual(BLOC)
  })

  it('lit des guillemets typographiques', () => {
    expect(valeur('{ “nom”: “Force”, “type”: “force”, “cycles”: 2, “seances”: [] }')).toMatchObject({
      nom: 'Force',
    })
  })

  it('retire les commentaires et les virgules en trop', () => {
    const texte = `{
      // le nom du bloc
      "nom": "Force", /* un cycle de plus */
      "type": "force",
      "cycles": 2,
      "seances": [ { "nom": "A", "exercices": [ ], }, ],
    }`
    expect(valeur(texte)).toMatchObject({ nom: 'Force', cycles: 2 })
  })

  it('ne touche pas à ce qui ressemble à un commentaire ou à une virgule dans une chaîne', () => {
    const texte = '{ "nom": "Force // lourde, ] fin", "x": 1, }'
    expect(valeur(texte)).toEqual({ nom: 'Force // lourde, ] fin', x: 1 })
  })

  it('garde les guillemets français et les apostrophes des titres', () => {
    const texte = '{ "nom": "L’« Étale » d’Antoine" }'
    expect(valeur(texte)).toEqual({ nom: 'L’« Étale » d’Antoine' })
  })

  it('dit où le JSON est cassé', () => {
    const lecture = lireBlocJson('{\n  "nom": "Force",\n  "type" "force"\n}')
    expect(lecture.ok).toBe(false)
    if (!lecture.ok) expect(lecture.message).toMatch(/ligne 3/)
  })

  it('refuse un texte vide', () => {
    const lecture = lireBlocJson('   \n ')
    expect(lecture.ok).toBe(false)
  })

  it('refuse ce qui n’est pas un objet', () => {
    expect(lireBlocJson('[1, 2]').ok).toBe(false)
    expect(lireBlocJson('42').ok).toBe(false)
  })
})
