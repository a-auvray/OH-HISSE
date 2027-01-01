import { afterEach, describe, expect, it, vi } from 'vitest'

import { api } from '../../../../api/client'
import { aPeindre, noter, oublier } from './fraiche'

describe('La séance qui vient d’être enregistrée', () => {
  afterEach(() => {
    oublier()
    vi.useRealTimers()
  })

  it('s’apprend de la saisie, sans qu’elle ait à le dire', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      Response.json({ id: 12, date: '2026-12-24' }, { status: 201 }),
    )
    await api.POST('/api/streetlifting/seances', { body: {} as never })
    await vi.waitFor(() => expect(aPeindre()).toMatchObject({ id: 12, date: '2026-12-24' }))
  })

  it('ignore une simple lecture et un refus', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      Response.json({ id: 1, date: 'x' }, { status: 422 }),
    )
    await api.POST('/api/streetlifting/seances', { body: {} as never })
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json([]))
    await api.GET('/api/streetlifting/seances', { params: { query: {} } })
    expect(aPeindre()).toBeNull()
  })

  it('n’est plus une nouvelle au bout d’un quart d’heure', () => {
    vi.useFakeTimers()
    noter({ id: 3, date: '2026-12-24' })
    vi.advanceTimersByTime(16 * 60_000)
    expect(aPeindre()).toBeNull()
  })
})
