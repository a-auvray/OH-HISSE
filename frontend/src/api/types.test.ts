import { expect, it } from 'vitest'

import { messageErreur } from './types'

const refus = (type: string, champ: string, ctx: object = {}, msg = 'Input should be…') =>
  messageErreur({ detail: [{ type, loc: ['body', champ], msg, ctx }] }, 'Non.')

it('les refus du serveur se lisent en français, avec le nom du champ à l’écran', () => {
  expect(refus('less_than_equal', 'heures', { le: 24 })).toBe('Sommeil : 24 au plus.')
  expect(refus('greater_than', 'poids_kg', { gt: 0 })).toBe('Poids : plus de 0.')
  expect(refus('missing', 'titre')).toBe('Titre : à remplir.')
  expect(refus('float_parsing', 'poids_kg')).toBe('Poids : un nombre est attendu.')
})

it('une règle écrite par l’appli garde ses mots', () => {
  expect(refus('value_error', 'fin', {}, 'Value error, La fin précède le début.')).toContain(
    'La fin précède le début.',
  )
})
