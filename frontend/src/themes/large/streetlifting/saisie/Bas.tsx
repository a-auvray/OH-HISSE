import { useState } from 'react'

import type { BlocLu } from '../../../../api/types'
import { aujourdhui, dateLongue, depuisIso, isoLocal, nombre } from '../../../../commun/format'
import type { Formulaire } from '../../../../espaces/streetlifting/formulaire'
import { usePesee } from '../../../../espaces/streetlifting/usePesee'
import {
  lienDe,
  type OptionProgramme,
  programmesProposes,
  valeurDuLien,
} from '../../../../espaces/streetlifting/useProgrammes'
import type { EtatSaisie } from '../../../../espaces/streetlifting/useSaisie'
import { compter } from './ecriture'
import { direManque, direReste, majuscule } from './mots'
import styles from './Saisie.module.css'
import { Tiroir } from './Tiroir'
import type { Ecriture } from './useEcriture'

const RESSENTIS = Array.from({ length: 10 }, (_, i) => i + 1)

/** Les derniers jours : une séance s'écrit le jour même, ou peu après. */
function derniersJours(): string[] {
  return Array.from({ length: 7 }, (_, i) => {
    const d = depuisIso(aujourdhui())
    d.setDate(d.getDate() - i)
    return isoLocal(d)
  })
}
const nomDuJour = (iso: string, rang: number) =>
  rang === 0 ? 'Aujourd’hui' : rang === 1 ? 'Hier' : majuscule(dateLongue(iso))

/** Ce qui vaut pour toute la séance, sur une ligne. */
export function Recap({
  saisie,
  formulaire,
  blocs,
}: {
  saisie: EtatSaisie
  formulaire: Formulaire
  blocs: readonly BlocLu[]
}) {
  const { changer } = saisie
  const [ouvert, setOuvert] = useState<'date' | 'programme' | 'note' | null>(null)
  const tiroir = (quoi: typeof ouvert) => ({
    ouvert: ouvert === quoi,
    ouvrir: (o: boolean) => setOuvert(o ? quoi : null),
  })
  const jours = derniersJours()
  const programmes = programmesProposes(blocs, formulaire, formulaire.date, saisie.reconnue)
  const valeur = valeurDuLien(formulaire)
  const toutes = programmes ? [...programmes.tete, ...programmes.groupes.flatMap((g) => g.options)] : []
  const choisie = toutes.find((o) => o.valeur === valeur)
  const option = (o: OptionProgramme) => (
    <button
      key={o.valeur}
      type="button"
      aria-pressed={o.valeur === valeur}
      onClick={() => {
        changer(lienDe(o.valeur))
        setOuvert(null)
      }}
    >
      {o.libelle}
    </button>
  )

  return (
    <div className={styles.recap}>
      <Tiroir
        nom="Date"
        libelle={formulaire.date ? majuscule(dateLongue(formulaire.date)) : 'Choisir la date'}
        {...tiroir('date')}
      >
        {jours.map((iso, i) => (
          <button
            key={iso}
            type="button"
            aria-pressed={iso === formulaire.date}
            onClick={() => {
              changer({ date: iso })
              setOuvert(null)
            }}
          >
            {nomDuJour(iso, i)}
          </button>
        ))}
        <label>
          Autre jour
          <input
            type="date"
            aria-label="Autre jour"
            value={formulaire.date}
            onChange={(e) => e.target.value && changer({ date: e.target.value })}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return
              e.preventDefault()
              setOuvert(null)
            }}
          />
        </label>
      </Tiroir>
      <input
        className={styles.nomSeance}
        aria-label="Nom de la séance"
        placeholder="Séance libre"
        autoComplete="off"
        value={formulaire.nom}
        onChange={(e) => changer({ nom: e.target.value })}
        // Entrée finit le mot ; elle n'enregistre pas une séance à moitié écrite.
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || e.ctrlKey || e.metaKey) return
          e.preventDefault()
          e.currentTarget.blur()
        }}
      />
      {programmes && (
        <Tiroir
          nom="Séance du programme"
          libelle={
            valeur === 'auto' && !saisie.reconnue?.automatique
              ? 'Programme : automatique'
              : (choisie?.libelle ?? 'Programme')
          }
          {...tiroir('programme')}
        >
          {programmes.tete.map(option)}
          {programmes.groupes.map((g) => (
            <div key={g.id} role="group" aria-label={g.nom}>
              <small>{g.nom}</small>
              {g.options.map(option)}
            </div>
          ))}
        </Tiroir>
      )}
      <div className={styles.ressenti} role="group" aria-label="Ressenti sur 10">
        <span aria-hidden="true">Ressenti</span>
        {RESSENTIS.map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={formulaire.ressenti === n}
            onClick={() => changer({ ressenti: formulaire.ressenti === n ? null : n })}
          >
            {n}
          </button>
        ))}
      </div>
      <Tiroir nom="Note" libelle={formulaire.note.trim() || 'Ajouter une note'} aDroite {...tiroir('note')}>
        <textarea
          aria-label="Note"
          value={formulaire.note}
          onChange={(e) => changer({ note: e.target.value })}
        />
      </Tiroir>
    </div>
  )
}

/** Dans le rouge de la carène : ce qui est fait, et le bouton qui l'écrit. */
export function Carene({ saisie, ecriture }: { saisie: EtatSaisie; ecriture: Ecriture }) {
  const { etat, exos, question } = ecriture
  const [supprime, setSupprime] = useState(false)
  const [pese, setPese] = useState(false)
  const pesee = usePesee(() => {
    setPese(false)
    saisie.repeser()
  })
  const probleme = question?.quoi === 'manque' ? direManque(question.manque) : saisie.problemes.join(' ')

  if (question?.quoi === 'reste')
    return (
      <div className={styles.carene}>
        <strong role="alert" data-question>
          {direReste(question.reste)}
        </strong>
        <button
          type="button"
          className={styles.valider}
          // La question est posée au clavier comme à la souris : Entrée répond oui.
          ref={(el) => el?.focus({ preventScroll: true })}
          onClick={ecriture.toutEstFait}
        >
          Oui, c’est fait
        </button>
        <button type="button" className={styles.lien} onClick={ecriture.seulementLePeint}>
          Non, enlève-les
        </button>
      </div>
    )
  if (supprime)
    return (
      <div className={styles.carene}>
        <strong role="alert">
          {probleme || 'Supprimer cette séance ? Elle disparaît du calendrier et de tes courbes.'}
        </strong>
        <button type="button" className={styles.valider} onClick={() => void saisie.supprimer()}>
          Supprimer
        </button>
        <button
          type="button"
          className={styles.lien}
          ref={(el) => el?.focus({ preventScroll: true })}
          onClick={() => setSupprime(false)}
        >
          Garder
        </button>
      </div>
    )

  const compte = compter(etat, exos, saisie.poidsKg)
  const sansPoids = compte.sansPoids && saisie.pesee === null
  return (
    <div className={styles.carene}>
      {probleme && <strong role="alert">{probleme}</strong>}
      {pese ? (
        <span className={styles.pesee}>
          <label>
            Ton poids
            <input
              inputMode="decimal"
              autoComplete="off"
              autoFocus
              value={pesee.poids}
              onChange={(e) => pesee.setPoids(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setPese(false)
                if (e.key !== 'Enter') return
                e.preventDefault()
                void pesee.enregistrer()
              }}
            />
            kg
          </label>
          <button
            type="button"
            className={styles.lien}
            disabled={pesee.enCours}
            onClick={() => void pesee.enregistrer()}
          >
            Enregistrer
          </button>
          {pesee.erreur && <strong role="alert">{pesee.erreur}</strong>}
        </span>
      ) : (
        !probleme &&
        compte.series > 0 && (
          <p className={styles.compte}>
            <span>
              <b>{nombre(compte.series)}</b> série{compte.series > 1 && 's'}
            </span>
            {compte.reps > 0 && (
              <span>
                {' '}
                <b>{nombre(compte.reps)}</b> répétition{compte.reps > 1 && 's'}
              </span>
            )}
            {compte.kilos > 0 && (
              <span>
                {' '}
                <b>{nombre(compte.kilos)}</b> kg {compte.sansPoids ? 'sans ton poids' : 'hissés'}
              </span>
            )}
          </p>
        )
      )}
      {sansPoids && !pese && !probleme && (
        <button type="button" className={styles.lien} onClick={() => setPese(true)}>
          Ajouter ton poids
        </button>
      )}
      {ecriture.corrigee && (
        <button type="button" className={styles.lien} onClick={ecriture.annulerLaCorrection}>
          Annuler mes changements
        </button>
      )}
      {saisie.id && (
        <button
          type="button"
          className={styles.lien}
          aria-label="Supprimer la séance"
          onClick={() => setSupprime(true)}
        >
          Supprimer
        </button>
      )}
      {exos.length > 0 && (
        <button
          type="submit"
          className={styles.valider}
          data-valider
          data-chiffres
          aria-label={saisie.id && !saisie.enCours ? 'Valider la séance' : undefined}
          disabled={saisie.enCours}
        >
          {saisie.enCours ? 'Enregistrement…' : saisie.id ? 'Valider' : 'Valider la séance'}
        </button>
      )}
    </div>
  )
}
