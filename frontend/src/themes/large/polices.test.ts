import { afterEach, expect, it, vi } from 'vitest'

import { surPolice } from './polices'

afterEach(() => Reflect.deleteProperty(document, 'fonts'))

it('ne dit rien sans police nouvelle, prévient quand une arrive, se tait une fois arrêté', () => {
  const polices = new EventTarget()
  Object.defineProperty(document, 'fonts', { value: polices, configurable: true })
  const finie = (n: number) =>
    polices.dispatchEvent(Object.assign(new Event('loadingdone'), { fontfaces: Array(n).fill({}) }))
  const suite = vi.fn()
  const arreter = surPolice(suite)
  finie(0)
  expect(suite).not.toHaveBeenCalled()
  finie(2)
  expect(suite).toHaveBeenCalledTimes(1)
  arreter()
  finie(1)
  expect(suite).toHaveBeenCalledTimes(1)
})

it('se passe de la liste des polices quand le navigateur ne l’a pas', () => {
  expect(() => surPolice(vi.fn())()).not.toThrow()
})
