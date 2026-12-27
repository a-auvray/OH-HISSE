import { Component, createRef, type ReactNode } from 'react'

import { essuyer, immobile, rouler, sobre } from '../../pieces/rouleau'
import { nappeDe } from './nappe'
import styles from './Saisie.module.css'

interface Props {
  /** Change quand toute la vue change : le rouleau passe alors d'un bord à l'autre. */
  ecran: string
  /** La couleur du rouleau. */
  couleur: string
  children: ReactNode
}

type Photo = { vue: Element } | { places: Map<string, [DOMRect, HTMLElement]> } | null

/** Le moment où la peinture couvre toute la coque : la vue change dessous. */
const COUVERT = 330
const TRAVERSEE = 780

/**
 * Ce qui bouge dans la saisie. Un morceau (`data-f`) qui change de place y glisse, un nouveau se peint, un ancien
 * s'essuie. Quand la vue change, un rouleau plein traverse la coque et laisse la suivante derrière lui. Rien
 * n'attend : la vue neuve répond au clavier dès le premier instant.
 */
export class Scene extends Component<Props> {
  racine = createRef<HTMLDivElement>()
  fantomes = createRef<HTMLDivElement>()
  glisses = new WeakMap<Element, Animation>()

  /** Le premier passage n'attend pas : la nappe se découpe pendant que rien ne bouge. */
  componentDidMount() {
    const preparer = () => this.fantomes.current && !sobre() && nappeDe(this.fantomes.current)
    if (typeof requestIdleCallback === 'function') requestIdleCallback(preparer)
    else setTimeout(preparer, 60)
  }

  getSnapshotBeforeUpdate(avant: Props): Photo {
    const racine = this.racine.current
    if (!racine || immobile() || !racine.animate) return null
    if (avant.ecran !== this.props.ecran) return racine.firstElementChild && { vue: racine.firstElementChild }
    const places = new Map<string, [DOMRect, HTMLElement]>()
    for (const el of racine.querySelectorAll<HTMLElement>('[data-f]'))
      places.set(el.dataset.f!, [el.getBoundingClientRect(), el])
    return { places }
  }

  componentDidUpdate(_: Props, __: unknown, photo: Photo) {
    const racine = this.racine.current
    if (!photo || !racine) return
    if ('vue' in photo) this.passer(photo.vue as HTMLElement, racine.firstElementChild as HTMLElement | null)
    else this.glisser(photo.places, racine)
  }

  passer(ancienne: HTMLElement, neuve: HTMLElement | null) {
    const calque = this.fantomes.current
    if (!calque) return
    calque.replaceChildren(ancienne)
    const partir = () => ancienne.remove()
    if (sobre()) {
      ancienne.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, fill: 'forwards' }).onfinish =
        partir
      neuve?.animate([{ opacity: 0 }, { opacity: 1 }], 220)
      return
    }
    ancienne.animate([{ opacity: 1 }, { opacity: 1 }], COUVERT).onfinish = partir
    neuve?.animate([{ opacity: 0 }, { opacity: 0 }], COUVERT)
    this.traverser(calque)
  }

  /** Une nappe de peinture plus large que l'écran, aux deux bords secs : elle ne fait que se déplacer. */
  traverser(calque: HTMLElement) {
    const nappe = nappeDe(calque)
    if (!nappe) return
    nappe.className = styles.nappe!
    calque.append(nappe)
    nappe.animate(
      [
        { transform: 'translateX(-100%)', easing: 'cubic-bezier(.22,.7,.36,1)' },
        { transform: 'translateX(-22%)', offset: COUVERT / TRAVERSEE, easing: 'linear' },
        { transform: 'translateX(-8%)', offset: 0.52, easing: 'cubic-bezier(.4,0,.6,1)' },
        { transform: 'translateX(74%)' },
      ],
      { duration: TRAVERSEE, fill: 'forwards' },
    ).onfinish = () => nappe.remove()
  }

  glisser(avant: Map<string, [DOMRect, HTMLElement]>, racine: HTMLElement) {
    const calque = this.fantomes.current
    const cadre = racine.getBoundingClientRect()
    const morceaux = [...racine.querySelectorAll<HTMLElement>('[data-f]')]
    const restes = new Set(morceaux.map((el) => el.dataset.f))
    // On mesure tout avant de bouger quoi que ce soit : un seul calcul de la page.
    for (const el of morceaux) this.glisses.get(el)?.cancel()
    const places = morceaux.map((el) => el.getBoundingClientRect())
    morceaux.forEach((el, i) => {
      const [a] = avant.get(el.dataset.f!) ?? []
      const b = places[i]!
      if (!a) {
        rouler(el, { delai: 30 + ((b.left - cadre.left) / cadre.width) * 220, duree: 300 })
        return
      }
      const taille = b.height ? a.height / b.height : 1
      const loin = Math.abs(a.left - b.left) + Math.abs(a.top - b.top) + Math.abs(taille - 1) * 100
      if (loin < 1.5 || sobre()) return
      this.glisses.set(
        el,
        el.animate(
          [
            { transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${taille})` },
            { transform: 'none' },
          ],
          { duration: Math.abs(taille - 1) > 0.02 ? 520 : 300, easing: 'cubic-bezier(.16,1,.3,1)' },
        ),
      )
    })
    if (!calque) return
    for (const [cle, [r, el]] of avant) {
      if (restes.has(cle) || el.isConnected) continue
      Object.assign(el.style, {
        position: 'absolute',
        left: `${r.left - cadre.left}px`,
        top: `${r.top - cadre.top}px`,
        margin: '0',
      })
      calque.append(el)
      const fin = essuyer(el)
      if (fin) fin.onfinish = () => el.remove()
      else el.remove()
    }
  }

  render() {
    return (
      <div className={styles.scene}>
        <div ref={this.racine} className={styles.vue}>
          {this.props.children}
        </div>
        <div
          ref={this.fantomes}
          className={styles.fantomes}
          style={{ color: this.props.couleur }}
          aria-hidden="true"
          inert
        />
      </div>
    )
  }
}
