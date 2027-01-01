import { afterEach, describe, expect, it, vi } from 'vitest'

import { demanderDAvance, prendreDAvance } from './avance'
import { api } from './client'

const url = `${window.location.origin}/api/objectifs`
const repondre = (corps: unknown, status = 200) =>
  vi
    .spyOn(globalThis, 'fetch')
    .mockImplementation(() => Promise.resolve(new Response(JSON.stringify(corps), { status })))

afterEach(() => {
  // Une écriture vide la réserve : rien ne passe d'un essai à l'autre.
  void prendreDAvance(new Request(url, { method: 'POST' }))
  vi.useRealTimers()
})

describe('ce qui est demandé d’avance', () => {
  it('sert une seule fois, et une seule demande part', async () => {
    const reseau = repondre([1])
    demanderDAvance(new Request(url))
    demanderDAvance(new Request(url))
    expect((await api.GET('/api/objectifs')).data).toEqual([1])
    expect(reseau).toHaveBeenCalledTimes(1)
    await api.GET('/api/objectifs')
    expect(reseau).toHaveBeenCalledTimes(2)
  })

  it('ne sert plus après une écriture, ni après douze secondes', () => {
    repondre([1])
    demanderDAvance(new Request(url))
    void prendreDAvance(new Request(url, { method: 'PUT' }))
    expect(prendreDAvance(new Request(url))).toBeNull()

    vi.useFakeTimers()
    demanderDAvance(new Request(url))
    vi.advanceTimersByTime(13_000)
    expect(prendreDAvance(new Request(url))).toBeNull()
  })

  it('un échec ne se voit pas : la page redemande elle-même', async () => {
    repondre({ detail: 'panne' }, 500)
    demanderDAvance(new Request(url))
    const reseau = repondre([])
    reseau.mockClear()
    expect((await api.GET('/api/objectifs')).data).toEqual([])
    expect(reseau).toHaveBeenCalledTimes(1)
  })
})
