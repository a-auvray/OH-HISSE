import { describe, expect, it, vi } from 'vitest'

import { avecReprise, type ReponseApi } from './reprise'

const ok = (data: string): ReponseApi<string> => ({ data, response: { status: 200 } })
const erreur = (status: number): ReponseApi<string> => ({ error: { detail: 'non' }, response: { status } })

describe('avecReprise', () => {
  it('rend la réponse du premier coup sans attendre', async () => {
    const appeler = vi.fn().mockResolvedValue(ok('a'))

    expect(await avecReprise(appeler, { delaiMs: 0 })).toEqual(ok('a'))
    expect(appeler).toHaveBeenCalledTimes(1)
  })

  it('rejoue une erreur du serveur puis rend la réponse', async () => {
    const appeler = vi.fn().mockResolvedValueOnce(erreur(503)).mockResolvedValueOnce(ok('b'))

    expect(await avecReprise(appeler, { delaiMs: 0 })).toEqual(ok('b'))
    expect(appeler).toHaveBeenCalledTimes(2)
  })

  it('rejoue un réseau qui n’est pas prêt (la requête échoue sans réponse)', async () => {
    const appeler = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(ok('c'))

    expect(await avecReprise(appeler, { delaiMs: 0 })).toEqual(ok('c'))
    expect(appeler).toHaveBeenCalledTimes(3)
  })

  it.each([404, 422, 401])('ne rejoue pas une erreur définitive (%i)', async (statut) => {
    const appeler = vi.fn().mockResolvedValue(erreur(statut))

    expect((await avecReprise(appeler, { delaiMs: 0 })).response.status).toBe(statut)
    expect(appeler).toHaveBeenCalledTimes(1)
  })

  it('rend la dernière réponse en erreur quand les essais sont épuisés', async () => {
    const appeler = vi.fn().mockResolvedValue(erreur(503))

    expect((await avecReprise(appeler, { essais: 3, delaiMs: 0 })).response.status).toBe(503)
    expect(appeler).toHaveBeenCalledTimes(3)
  })

  it('relève l’erreur réseau quand les essais sont épuisés', async () => {
    const appeler = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'))

    await expect(avecReprise(appeler, { essais: 2, delaiMs: 0 })).rejects.toThrow('Failed to fetch')
    expect(appeler).toHaveBeenCalledTimes(2)
  })

  it('double l’attente à chaque nouvel essai', async () => {
    vi.useFakeTimers()
    try {
      const appeler = vi.fn().mockResolvedValue(erreur(503))
      const fin = avecReprise(appeler, { essais: 3, delaiMs: 100 })

      await vi.advanceTimersByTimeAsync(99)
      expect(appeler).toHaveBeenCalledTimes(1)
      await vi.advanceTimersByTimeAsync(1)
      expect(appeler).toHaveBeenCalledTimes(2)
      await vi.advanceTimersByTimeAsync(199)
      expect(appeler).toHaveBeenCalledTimes(2)
      await vi.advanceTimersByTimeAsync(1)
      expect(appeler).toHaveBeenCalledTimes(3)
      await fin
    } finally {
      vi.useRealTimers()
    }
  })
})
