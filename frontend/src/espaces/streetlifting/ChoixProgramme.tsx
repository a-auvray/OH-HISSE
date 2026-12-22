import { api } from '../../api/client'
import { type BlocLu, messageErreur, type SeanceLue } from '../../api/types'
import { dateCourte } from '../../commun/format'
import { exiger, useDonnees } from '../../commun/useDonnees'
import type { Formulaire } from './formulaire'
import ui from './ui.module.css'

type Lien = Pick<Formulaire, 'bloc_id' | 'rang_modele' | 'hors_programme'>

const AUTO = 'auto'
const HORS = 'hors'

const valeurDe = ({ bloc_id, rang_modele, hors_programme }: Lien) =>
  hors_programme ? HORS : bloc_id === null ? AUTO : `${bloc_id}:${rang_modele ?? ''}`

function lienDe(valeur: string): Lien {
  if (valeur === AUTO || valeur === HORS)
    return { bloc_id: null, rang_modele: null, hors_programme: valeur === HORS }
  const [bloc, rang] = valeur.split(':')
  return { bloc_id: Number(bloc), rang_modele: rang ? Number(rang) : null, hors_programme: false }
}

/** « Traction 4×6, prévue le 11 déc. » */
const nomPrevu = (titre: string, date: string | null | undefined) =>
  date ? `${titre}, prévue le ${dateCourte(date)}` : titre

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
  const [blocs] = useDonnees(
    async () => exiger(await api.GET('/api/streetlifting/blocs'), (e) => messageErreur(e)),
    [],
  )
  const liste: BlocLu[] = blocs.etat === 'pret' ? blocs.valeur : []
  // Les programmes en cours à cette date, et celui déjà choisi.
  const proposes = liste.filter(
    (b) => b.id === lien.bloc_id || (b.debut <= date && (b.fin === null || b.fin >= date)),
  )
  if (proposes.length === 0 && !lien.hors_programme) return null

  return (
    <label className={className}>
      <span>Séance du programme</span>
      <select className={ui.champ} value={valeurDe(lien)} onChange={(e) => changer(lienDe(e.target.value))}>
        <option value={AUTO}>
          {reconnue?.automatique
            ? `Reconnue : ${nomPrevu(reconnue.titre, reconnue.date)}`
            : 'Automatique, d’après l’exercice et la date'}
        </option>
        <option value={HORS}>Hors programme</option>
        {proposes.map((b) => (
          <optgroup key={b.id} label={b.nom}>
            {b.id === lien.bloc_id && lien.rang_modele === null && (
              <option value={`${b.id}:`}>Séance non précisée</option>
            )}
            {b.seances.map((s, rang) => (
              <option key={rang} value={`${b.id}:${rang}`}>
                {nomPrevu(s.titre ?? s.nom, s.date)}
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
