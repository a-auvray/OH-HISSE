import type { SeanceLue } from '../../api/types'
import ui from './ui.module.css'
import { type Lien, lienDe, nomPrevu, programmesProposes, useBlocs, valeurDuLien } from './useProgrammes'

/** À quelle séance du programme correspond celle-ci. L'appli la reconnaît ; on peut corriger. */
export function ChoixProgramme({
  lien,
  date,
  reconnue,
  changer,
  className,
}: {
  lien: Lien
  date: string
  reconnue: SeanceLue['programme']
  changer: (lien: Lien) => void
  className?: string
}) {
  const blocs = useBlocs()
  const choix = programmesProposes(blocs.etat === 'pret' ? blocs.valeur : [], lien, date, reconnue)
  if (!choix) return null

  return (
    <label className={className}>
      <span>Séance du programme</span>
      <select
        className={ui.champ}
        value={valeurDuLien(lien)}
        onChange={(e) => changer(lienDe(e.target.value))}
      >
        {choix.tete.map((o) => (
          <option key={o.valeur} value={o.valeur}>
            {o.libelle}
          </option>
        ))}
        {choix.groupes.map((g) => (
          <optgroup key={g.id} label={g.nom}>
            {g.options.map((o) => (
              <option key={o.valeur} value={o.valeur}>
                {o.libelle}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  )
}

/** Dans une séance déjà faite : celle du programme à laquelle elle correspond. */
export function SeanceReconnue({ programme }: { programme: SeanceLue['programme'] }) {
  if (!programme) return null
  return (
    <p>
      {programme.automatique ? 'Reconnue comme' : 'Rattachée à'} « {nomPrevu(programme.titre, programme.date)}{' '}
      » du programme {programme.bloc}.
    </p>
  )
}
