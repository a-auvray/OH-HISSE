import { afterEach, expect, it, vi } from 'vitest'

import type { Conditions } from '../../../api/types'
import { rendre } from '../../../test/rendu'
import { monde } from '../monde/monde'
import { Reglette } from './Journee'

afterEach(() => vi.restoreAllMocks())

it('colore chaque heure de h à h+1, et garde le reste de l’heure commencée', () => {
  vi.spyOn(monde, 'horizon', 'get').mockReturnValue(4)
  const heure = (h: number, danger: string) => ({ instant: `2026-12-27T${h}:00:00`, danger })
  const mer = {
    heures: [heure(13, 'noir'), heure(14, 'rouge'), heure(15, 'vert'), heure(16, 'vert')],
    soleil: [],
  } as unknown as Conditions
  rendre(<Reglette mer={mer} decalage={0} maintenant={new Date('2026-12-27T14:30:00')} montree />)

  const cases = [...document.querySelectorAll<HTMLElement>('i[data-niveau]')]
  expect(cases.map((c) => [c.dataset.niveau, c.style.left])).toEqual([
    // 14 h : il en reste une demi-heure, soit un huitième des quatre heures.
    ['rouge', '0%'],
    ['vert', '12.5%'],
    ['vert', '37.5%'],
  ])
  expect(cases[0]!.style.width).toContain('12.5%')
})
