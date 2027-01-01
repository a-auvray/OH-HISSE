import { useRef, useState } from 'react'

import type { BlocLu, SeanceDuJour } from '../../../../api/types'
import { aujourdhui, dateLongue } from '../../../../commun/format'
import type { Catalogue } from '../../../../espaces/streetlifting/catalogue'
import { derniereFois } from '../../../../espaces/streetlifting/dernieres'
import type { Module } from '../../../../espaces/streetlifting/formulaire'
import { Pochoir } from '../../pieces/Pochoir'
import { seriesDejaHissees } from '../series'
import { Enleve } from './Enleve'
import { corpsDuChoix, type Taille } from './miseEnPage'
import { direGroupe, majuscule, nomCourt, nomDuModule, TEINTES } from './mots'
import styles from './Saisie.module.css'
import type { Ecriture } from './useEcriture'

/** « 21 décembre » : le jour de la semaine n'aide pas à se souvenir. */
const jourDe = (iso: string) => dateLongue(iso).replace(/^\S+ /, '')

/** Ce qu'on a fait la dernière fois, ou le test que le programme prévoit. */
function repereDe(module: Module, ecriture: Ecriture, catalogue: Catalogue, blocs: readonly BlocLu[]) {
  if (module === 'test') {
    const prevu = blocs
      .flatMap((b) => b.seances)
      .filter((s) => s.type_seance === 'test' && s.date && s.date >= aujourdhui())
      .toSorted((a, b) => (a.date ?? '').localeCompare(b.date ?? ''))[0]
    if (prevu?.date)
      return {
        quoi: (prevu.titre ?? prevu.nom).replace(/^Test 1RM /, ''),
        quand: `prévu le ${jourDe(prevu.date)}`,
      }
  }
  const derniere = derniereFois(ecriture.avant, module, catalogue.categorie)
  const exercice = derniere && catalogue.exercice(derniere.exercice_id)
  if (!derniere || !exercice) return null
  return {
    quoi: `${majuscule(nomCourt(exercice))} ${direGroupe(derniere.groupe, exercice, module, false)}`,
    quand: jourDe(derniere.date),
  }
}

/** Par quoi commencer : quatre mots tracés sur la coque. Celui qu'on touche se peint, et la séance s'ouvre. */
export function Choix({
  ecriture,
  catalogue,
  blocs,
  seance,
  taille,
  u,
}: {
  ecriture: Ecriture
  catalogue: Catalogue
  blocs: readonly BlocLu[]
  seance: SeanceDuJour | null
  taille: Taille
  u: number
}) {
  const { disponibles, modeles } = catalogue
  const rangs = (
    disponibles.length > 2 ? [disponibles.slice(0, 2), disponibles.slice(2)] : [disponibles]
  ).filter((r) => r.length > 0)
  const corps = corpsDuChoix(
    taille,
    u,
    rangs.map((r) => r.map(nomDuModule)),
  )
  const mots = useRef<HTMLDivElement>(null)

  const jour = seance?.bloc && seance.propositions.length > 0 ? seance : null
  return (
    <div className={styles.choix}>
      <h2 className="sr-only">Par quoi tu as commencé ?</h2>
      <div
        className={styles.mots}
        data-chiffres
        ref={mots}
        onKeyDown={(e) => {
          const sens = { ArrowRight: 1, ArrowDown: 2, ArrowLeft: -1, ArrowUp: -2 }[e.key]
          if (!sens) return
          const boutons = [...(mots.current?.querySelectorAll('button') ?? [])]
          const cible = boutons[boutons.indexOf(e.target as HTMLButtonElement) + sens]
          e.preventDefault()
          cible?.focus()
        }}
      >
        {rangs.map((ligne, k) => (
          <div key={k} className={styles.rang}>
            {ligne.map((module) => (
              <Mot
                key={module}
                module={module}
                touche={disponibles.indexOf(module) + 1}
                corps={corps[k] ?? 100}
                repere={repereDe(module, ecriture, catalogue, blocs)}
                choisir={() => ecriture.ajouter(module)}
              />
            ))}
          </div>
        ))}
      </div>
      <div className={styles.modeles} role="group" aria-label="Séances déjà prêtes">
        {(jour || modeles.length > 0) && <span aria-hidden="true">Déjà prête</span>}
        {jour && (
          <button
            type="button"
            className={styles.lien}
            data-jour
            onClick={() => ecriture.poserSeanceDuJour(jour, seriesDejaHissees(jour))}
          >
            {jour.nom ?? 'Ta séance'},{' '}
            {jour.prevue_le && jour.prevue_le !== aujourdhui()
              ? `prévue ${dateLongue(jour.prevue_le)}`
              : 'ta séance du jour'}
          </button>
        )}
        {modeles.map((m) => (
          <button key={m.nom} type="button" className={styles.lien} onClick={() => ecriture.poserModele(m)}>
            {m.nom}
          </button>
        ))}
        <Enleve ecriture={ecriture} />
      </div>
    </div>
  )
}

function Mot({
  module,
  touche,
  corps,
  repere,
  choisir,
}: {
  module: Module
  touche: number
  corps: number
  repere: { quoi: string; quand: string } | null
  choisir: () => void
}) {
  const [main, setMain] = useState<number | null>(null)
  const nom = nomDuModule(module)
  return (
    <button
      type="button"
      className={styles.mot}
      aria-label={repere ? `${nom}. ${repere.quoi}, ${repere.quand}` : nom}
      aria-keyshortcuts={String(touche)}
      onPointerEnter={(e) => setMain(Math.max(0, e.clientX - e.currentTarget.getBoundingClientRect().left))}
      onPointerLeave={() => setMain(null)}
      onFocus={(e) => e.currentTarget.matches(':focus-visible') && setMain(0)}
      onBlur={() => setMain(null)}
      onClick={choisir}
    >
      <Pochoir
        texte={nom}
        peint={false}
        couleur={TEINTES[module]}
        main={main}
        className={styles.grandMot}
        style={{ fontSize: `${corps.toFixed(1)}px` }}
      />
      <span className={styles.repere}>
        <kbd>{touche}</kbd>
        {repere && (
          <span>
            {repere.quoi}
            <small>{repere.quand}</small>
          </span>
        )}
      </span>
    </button>
  )
}
