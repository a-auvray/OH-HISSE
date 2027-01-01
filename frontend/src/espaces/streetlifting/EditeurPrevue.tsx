import { useEffect, useRef } from 'react'

import type { Exercice, SeancePrevue } from '../../api/types'
import { useContenu } from './useContenu'

/** Les classes du thème : le formulaire est le même partout, sa peinture non. */
export interface HabitEditeur {
  formulaire?: string | undefined
  lignes?: string | undefined
  champ?: string | undefined
  bouton?: string | undefined
  principal?: string | undefined
  mot?: string | undefined
  erreur?: string | undefined
  gestes?: string | undefined
}

/** Changer les exercices, séries, répétitions et charges d'une séance prévue, pour ce jour-là seulement. */
export function EditeurPrevue({
  prevue,
  exercices,
  habit,
  fait,
  fermer,
}: {
  prevue: SeancePrevue
  exercices: Exercice[]
  habit: HabitEditeur
  fait: (phrase: string) => void
  fermer: () => void
}) {
  const c = useContenu({ prevue, exercices, fait })
  const ref = useRef<HTMLFormElement>(null)
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('input')?.focus({ preventScroll: true })
  }, [])

  const nombre = (nom: string, valeur: string, max: number, ecrire: (v: string) => void) => (
    <input
      className={habit.champ}
      type="number"
      inputMode="numeric"
      min={1}
      max={max}
      required
      aria-label={nom}
      value={valeur}
      onChange={(e) => ecrire(e.target.value)}
      onFocus={(e) => e.target.select()}
    />
  )
  const choix = (valeur: number, parmi: Exercice[], ecrire: (id: number) => void) => (
    <select
      className={habit.champ}
      aria-label="Exercice"
      value={valeur}
      onChange={(e) => ecrire(Number(e.target.value))}
    >
      {parmi.map((e) => (
        <option key={e.id} value={e.id}>
          {e.nom}
        </option>
      ))}
    </select>
  )
  const enlever = (cle: number, id: number) => (
    <button
      type="button"
      className={habit.bouton}
      data-enlever
      aria-label={`Enlever ${exercices.find((e) => e.id === id)?.nom ?? 'cet exercice'}`}
      onClick={() => c.enlever(cle)}
    >
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <path d="m5 5 10 10M15 5 5 15" />
      </svg>
    </button>
  )

  return (
    <form
      ref={ref}
      className={habit.formulaire}
      aria-label={`Modifier ${prevue.titre}`}
      noValidate
      onSubmit={(e) => void c.enregistrer(e)}
    >
      <ul className={habit.lignes}>
        {c.lignes.map((l) => (
          <li key={l.cle}>
            {choix(l.exercice_id, c.mouvements, (exercice_id) => c.ecrire(l.cle, { exercice_id }))}
            {nombre('Séries', l.series, 20, (series) => c.ecrire(l.cle, { series }))}
            <span aria-hidden="true">×</span>
            {l.methode === 'maintien'
              ? nombre('Secondes à tenir', l.duree, 600, (duree) => c.ecrire(l.cle, { duree }))
              : nombre('Répétitions', l.reps, 100, (reps) => c.ecrire(l.cle, { reps }))}
            {l.methode === 'maintien' && <span aria-hidden="true">s</span>}
            <label>
              <input
                className={habit.champ}
                inputMode="decimal"
                aria-label="Charge en kilos"
                placeholder="–"
                value={l.charge}
                onChange={(e) => c.ecrire(l.cle, { charge: e.target.value })}
                onFocus={(e) => e.target.select()}
              />
              <span aria-hidden="true">kg</span>
            </label>
            {enlever(l.cle, l.exercice_id)}
          </li>
        ))}
        {c.renfo.map((r) => (
          <li key={r.cle}>
            {choix(r.exercice_id, c.deRenfo, (exercice_id) => c.ecrireRenfo(r.cle, { exercice_id }))}
            {nombre('Séries', r.series, 20, (series) => c.ecrireRenfo(r.cle, { series }))}
            <span data-large>{Number(r.series) > 1 ? 'séries' : 'série'}</span>
            {enlever(r.cle, r.exercice_id)}
          </li>
        ))}
      </ul>
      {c.erreur && (
        <p className={habit.erreur} role="alert">
          {c.erreur}
        </p>
      )}
      <div className={habit.gestes}>
        <button type="button" className={habit.bouton} disabled={!c.mouvements.length} onClick={c.ajouter}>
          Ajouter un exercice
        </button>
        {c.deRenfo.length > 0 && (
          <button type="button" className={habit.bouton} onClick={c.ajouterRenfo}>
            Ajouter du renfo
          </button>
        )}
      </div>
      <p className={habit.mot}>Pour ce jour seulement. Les charges resteront celles que tu écris.</p>
      <div className={habit.gestes}>
        <button type="submit" className={habit.principal} disabled={c.enCours || c.inchange}>
          Enregistrer
        </button>
        <button type="button" className={habit.bouton} onClick={fermer}>
          Annuler
        </button>
      </div>
    </form>
  )
}
