import { type PointerEvent, useEffect, useRef, useState } from 'react'

/** Les deux jours dans l'ordre, quel que soit le sens dans lequel on les a pris. */
const enOrdre = (a: string, b: string) => (a <= b ? { debut: a, fin: b } : { debut: b, fin: a })

/**
 * Choisir des jours qui se suivent : à la souris, on glisse du premier au dernier ; sinon (doigt, clavier, clic)
 * on prend le premier puis le dernier. On peut changer de mois entre les deux.
 */
export function useColoriage(choisi: (jours: { debut: string; fin: string }) => void) {
  const [actif, setActif] = useState(false)
  const [depart, setDepart] = useState<string | null>(null)
  const [vise, setVise] = useState<string | null>(null)
  const glisse = useRef<string | null>(null)
  // Le clic qui suit un appui de souris a déjà été traité par l'appui.
  const appuye = useRef(false)

  function arreter() {
    setActif(false)
    setDepart(null)
    setVise(null)
    glisse.current = null
  }

  function finir(a: string, b: string) {
    arreter()
    choisi(enOrdre(a, b))
  }

  function prendre(iso: string) {
    if (depart) return finir(depart, iso)
    setDepart(iso)
    setVise(iso)
  }

  useEffect(() => {
    if (!actif) return
    const touche = (e: KeyboardEvent) => {
      if (e.key === 'Escape') arreter()
    }
    const lacher = () => {
      glisse.current = null
    }
    window.addEventListener('keydown', touche)
    window.addEventListener('pointerup', lacher)
    return () => {
      window.removeEventListener('keydown', touche)
      window.removeEventListener('pointerup', lacher)
    }
  }, [actif])

  const zone = depart ? enOrdre(depart, vise ?? depart) : null

  return {
    actif,
    depart,
    commencer: () => setActif(true),
    arreter,
    /** Les jours pris jusqu'ici, tant que le choix n'est pas fini. */
    zone,
    /** Le geste d'un thème qui suit le doigt : prendre un jour, puis en viser d'autres. */
    prendre,
    viser: setVise,
    choisi: (iso: string) => zone !== null && iso >= zone.debut && iso <= zone.fin,
    /** Ce que le bouton posé sur chaque jour écoute. */
    gestes: (iso: string) => ({
      onPointerDown: (e: PointerEvent) => {
        appuye.current = e.pointerType === 'mouse'
        if (!appuye.current || e.button !== 0) return
        if (!depart) glisse.current = iso
        prendre(iso)
      },
      onPointerEnter: () => depart && setVise(iso),
      onPointerUp: () => {
        if (glisse.current && glisse.current !== iso) finir(glisse.current, iso)
      },
      onFocus: () => depart && setVise(iso),
      onClick: () => {
        if (!appuye.current) prendre(iso)
        appuye.current = false
      },
    }),
  }
}
