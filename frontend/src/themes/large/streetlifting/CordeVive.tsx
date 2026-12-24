import { useLayoutEffect, useRef } from 'react'

import { useTheme } from '../../contexte'
import { borne, hisse } from '../monde/lumiere'
import { chemin, type Point, torons } from '../pieces/torons'
import { entreDeux, repartir } from './souplesse'

const DEROULER = 1250
const TENDRE = 950

/**
 * La corde de l'analyse : elle se déroule en arrivant, puis passe d'une forme à l'autre sans jamais sauter,
 * même si on change d'avis en route. Le mouvement écrit directement dans le dessin : React ne redessine rien.
 */
export function CordeVive({
  trace,
  epaisseur,
  taille,
}: {
  trace: readonly Point[]
  epaisseur: number
  /** Change quand seul le cadre a changé : la corde suit alors sans jouer. */
  taille: string
}) {
  const { animation } = useTheme()
  const ombre = useRef<SVGPathElement>(null)
  const ame = useRef<SVGPathElement>(null)
  const toron = useRef<SVGPathElement>(null)
  const eclat = useRef<SVGPathElement>(null)
  /** La forme affichée à cet instant (nulle tant que la corde n'est pas entièrement déroulée). */
  const vue = useRef<Point[] | null>(null)
  const cadre = useRef(taille)
  /** Quand elle a commencé à se dérouler : une donnée qui arrive entre-temps ne la fait pas recommencer. */
  const naissance = useRef(0)

  useLayoutEffect(() => {
    const dessiner = (p: readonly Point[]) => {
      const d = chemin(p)
      const brins = torons(p, epaisseur)
      ombre.current?.setAttribute('d', d)
      ame.current?.setAttribute('d', d)
      toron.current?.setAttribute('d', brins.toron)
      eclat.current?.setAttribute('d', brins.eclat)
    }
    const but = repartir(trace)
    const depart = vue.current
    const memeCadre = cadre.current === taille
    cadre.current = taille
    // Sans animation, dans un onglet caché ou quand seul le cadre change : la bonne forme, tout de suite.
    if (animation !== 'cinema' || document.hidden || (depart && !memeCadre)) {
      vue.current = but
      dessiner(trace)
      return
    }
    const ys = but.map(([, y]) => y)
    const mou = Math.min(90, 30 + (Math.max(...ys) - Math.min(...ys)) * 0.25)
    let image = 0
    let debut = 0
    const pas = (n: number) => {
      if (depart) debut ||= n
      else debut = naissance.current ||= n
      const t = borne((n - debut) / (depart ? TENDRE : DEROULER))
      if (t >= 1) {
        vue.current = but
        dessiner(trace)
        return
      }
      if (depart) {
        vue.current = entreDeux(depart, but, t, mou)
        dessiner(vue.current)
      } else {
        // Première apparition : on la hisse en deux tractions, « oh… hisse ! ».
        dessiner(but.slice(0, Math.max(2, Math.ceil(borne(hisse(t)) * but.length))))
      }
      image = requestAnimationFrame(pas)
    }
    if (depart) dessiner(depart)
    image = requestAnimationFrame(pas)
    return () => cancelAnimationFrame(image)
  }, [trace, epaisseur, animation, taille])

  return (
    <g aria-hidden="true" fill="none" strokeLinecap="round" data-corde>
      <path
        ref={ombre}
        transform={`translate(0 ${epaisseur * 0.7})`}
        stroke="#01090f"
        strokeOpacity={0.5}
        strokeWidth={epaisseur * 0.92}
      />
      <path ref={ame} stroke="#5d3d18" strokeWidth={epaisseur} />
      <path ref={toron} stroke="#d8ac69" strokeWidth={epaisseur * 0.43} />
      <path ref={eclat} stroke="#fbe6bd" strokeWidth={epaisseur * 0.155} />
    </g>
  )
}
