import { type ReactNode, useEffect, useRef } from 'react'

import type { Catalogue } from '../../../../espaces/streetlifting/catalogue'
import {
  changerPriseDeRep,
  type Methode,
  type Prise,
  prisesParRep,
} from '../../../../espaces/streetlifting/formulaire'
import { changerMethode } from '../../../../espaces/streetlifting/gestes'
import { METHODES, PRISES } from '../../../../espaces/streetlifting/modules'
import { ciblesDe, type Exo, modifier } from './ecriture'
import { nomCourt } from './mots'
import styles from './Saisie.module.css'
import type { Ecriture } from './useEcriture'

interface Option<T> {
  valeur: T
  nom: string
  la: boolean
}

/** Une liste à même la coque, à la place de la réglette : flèches, Entrée, ou un doigt. */
function Liste<T extends string | number>({
  nom,
  options,
  choisir,
  fermer,
  prendre = true,
  children,
}: {
  nom: string
  options: Option<T>[]
  choisir: (valeur: T) => void
  fermer: () => void
  /** Le clavier vient dessus à l'ouverture. */
  prendre?: boolean
  children?: ReactNode
}) {
  const boite = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!prendre) return
    const el = boite.current
    const la =
      el?.querySelector<HTMLElement>('[aria-selected="true"]') ??
      el?.querySelector<HTMLElement>('[role="option"]')
    la?.focus({ preventScroll: true })
  }, [prendre])
  const la = Math.max(
    0,
    options.findIndex((o) => o.la),
  )
  return (
    <div className={styles.liste} ref={boite}>
      <div
        role="listbox"
        aria-label={nom}
        aria-orientation="horizontal"
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault()
            e.stopPropagation()
            return fermer()
          }
          const sens = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
          if (!sens) return
          e.preventDefault()
          const tous = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="option"]')]
          tous[tous.indexOf(e.target as HTMLElement) + sens]?.focus()
        }}
      >
        {options.map((o, i) => (
          <button
            key={o.valeur}
            type="button"
            role="option"
            aria-selected={o.la}
            tabIndex={i === la ? 0 : -1}
            onClick={() => choisir(o.valeur)}
          >
            {o.nom}
          </button>
        ))}
      </div>
      {children}
    </div>
  )
}

export function Listes({ exo, ecriture, catalogue }: { exo: Exo; ecriture: Ecriture; catalogue: Catalogue }) {
  const { etat, ou, appliquer, refermer } = ecriture
  if (!ou) return null
  if (ou.champ === 'nom') {
    const liste = [...catalogue.choix[exo.module], ...(exo.module === 'volume' ? catalogue.renfo : [])]
    return (
      <Liste
        nom="Exercice"
        options={liste.map((e) => ({ valeur: e.id, nom: nomCourt(e), la: e.id === exo.exercice.id }))}
        choisir={ecriture.choisirExercice}
        fermer={() => refermer()}
      />
    )
  }
  const { groupe } = exo
  if (!groupe) return null
  if (ou.champ === 'methode')
    return (
      <Liste
        nom="Méthode"
        options={[
          { valeur: '', nom: 'Séries normales', la: !groupe.methode },
          ...METHODES.map((m) => ({ valeur: m.valeur, nom: m.nom, la: m.valeur === groupe.methode })),
        ]}
        choisir={(valeur) => {
          const e = modifier(etat, exo, (g) => changerMethode(g, (valeur || null) as Methode | null))
          appliquer(e)
          refermer(e)
        }}
        fermer={() => refermer()}
      />
    )

  const cibles = ou.serie ? ciblesDe(groupe, ou.serie) : groupe.series
  const premiere = ciblesDe(groupe, ou.serie)[0]
  const meme = (p: Prise) => cibles.every((s) => s.prise === p && !s.prises)
  const parRep =
    groupe.methode === 'cluster' && premiere?.typeSerie === 'travail' ? prisesParRep(premiere) : []
  return (
    <Liste
      nom="Prise"
      options={PRISES.map((p) => ({ valeur: p.valeur, nom: p.nom, la: meme(p.valeur) }))}
      choisir={(valeur) => {
        const cles = new Set(cibles.map((s) => s.cle))
        const prise = meme(valeur) ? null : valeur
        const e = modifier(etat, exo, (g) => ({
          ...g,
          series: g.series.map((s) => (cles.has(s.cle) ? { ...s, prise, prises: null } : s)),
        }))
        appliquer(e)
        refermer(e)
      }}
      fermer={() => refermer()}
    >
      {premiere && parRep.length > 1 && (
        <div className={styles.parRep} role="group" aria-label="Prise de chaque répétition">
          <span aria-hidden="true">ou</span>
          {parRep.map((prise, i) => {
            const rang = PRISES.findIndex((p) => p.valeur === prise)
            const suivante = PRISES[(rang + 1) % PRISES.length]!
            return (
              <button
                key={i}
                type="button"
                aria-label={`Répétition ${i + 1} : ${PRISES[rang]?.nom.toLowerCase() ?? 'prise non précisée'}`}
                onClick={() =>
                  appliquer(
                    modifier(etat, exo, (g) => ({
                      ...g,
                      series: changerPriseDeRep(g.series, premiere.cle, i, suivante.valeur),
                    })),
                  )
                }
              >
                <small>{i + 1}</small> {PRISES[rang]?.nom.toLowerCase() ?? '?'}
              </button>
            )
          })}
        </div>
      )}
    </Liste>
  )
}
