import { useIsPresent } from 'motion/react'
import { useLayoutEffect, useRef } from 'react'

import { offrirPlace } from './place'

/** La place réservée au rappel dans une page. Une page qui s'en va la rend tout de suite. */
export function PlaceDuRappel({ className }: { className?: string | undefined }) {
  const place = useRef<HTMLDivElement>(null)
  const presente = useIsPresent()
  useLayoutEffect(() => (presente && place.current ? offrirPlace(place.current) : undefined), [presente])
  return <div ref={place} className={className} data-place-rappel />
}
