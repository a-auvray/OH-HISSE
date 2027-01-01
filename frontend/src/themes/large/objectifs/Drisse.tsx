import { useMemo, useState } from 'react'
import { Link } from 'react-router'

import type { BlocLu, ObjectifLu } from '../../../api/types'
import { aujourdhui, dateCourte, dateLongue } from '../../../commun/format'
import { type SeancePlacee, toutesLesSeances } from '../../../espaces/streetlifting/etatDesSeances'
import { TYPES_SEANCE } from '../../../espaces/streetlifting/types'
import { Corde } from '../pieces/Corde'
import { Plaque } from '../pieces/Plaque'
import { Fanal } from '../streetlifting/calendrier/Fanal'
import styles from './Drisse.module.css'
import { drisse, type Ecran, lampe, type PavillonPose, poserSeances } from './geometrie'

const ETATS = { faite: 'faite', prevue: 'prévue', retard: 'à rattraper', abandonnee: 'abandonnée' } as const

const phrase = (s: SeancePlacee) =>
  [s.date && dateLongue(s.date), s.titre, ETATS[s.etat]].filter(Boolean).join(', ')

const majuscule = (texte: string) => `${texte.charAt(0).toUpperCase()}${texte.slice(1)}`

/**
 * La drisse des séances : les programmes qui mènent à l'objectif, une plaque par séance, pendue à sa date.
 * Peinte, elle est faite ; tracée, elle est à venir ; en pavillon ambre, elle est à rattraper. La corde remonte à
 * la lampe le jour venu. Survoler une plaque dit la séance.
 */
export function Drisse({
  objectif,
  blocs,
  ecran,
}: {
  objectif: ObjectifLu
  /** null tant que les programmes ne sont pas lus : leurs noms suffisent à la page. */
  blocs: BlocLu[] | null
  ecran: Ecran
}) {
  const [survolee, setSurvolee] = useState<PavillonPose | null>(null)
  const jour = aujourdhui()
  const enCours = objectif.statut === 'en_cours'
  const { trace, y } = useMemo(() => drisse(ecran, enCours), [ecran, enCours])
  const lies = useMemo(
    () =>
      objectif.blocs
        .flatMap((b) => blocs?.find((x) => x.id === b.id) ?? [])
        .map((b) => ({ id: b.id, nom: b.nom, seances: toutesLesSeances(b, jour) })),
    [objectif.blocs, blocs, jour],
  )
  const { pavillons, xAujourdhui } = useMemo(
    () => poserSeances(lies, objectif.date_cible, jour, ecran, enCours),
    [lies, objectif.date_cible, jour, ecran, enCours],
  )
  const comptees = pavillons.filter((p) => p.etat !== 'abandonnee')
  const faites = comptees.filter((p) => p.etat === 'faite').length
  const prochaine = [...pavillons]
    .filter((p) => enCours && p.etat === 'prevue')
    .sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''))[0]
  // Une date sous chaque pavillon, tant qu'elles ne se touchent pas.
  let dernier = -Infinity
  const legendes = new Map<string, string>()
  let mois = ''
  for (const p of [...pavillons].sort((a, b) => a.px - b.px)) {
    if (!p.date || p.px - dernier < Math.max(46, 50 * ecran.u)) continue
    dernier = p.px
    const nouveau = p.date.slice(0, 7) !== mois
    mois = p.date.slice(0, 7)
    legendes.set(p.cle, nouveau ? dateCourte(p.date) : String(Number(p.date.slice(8))))
  }

  return (
    <section className={styles.drisse} aria-label="Les programmes qui y mènent">
      <svg className={styles.cordage} width={ecran.l} height={ecran.h}>
        <Corde trace={trace} epaisseur={Math.max(4.5, 6.5 * ecran.u)} delai={150} />
      </svg>
      <div className={styles.programmes}>
        {objectif.blocs.length ? (
          objectif.blocs.map((b) => (
            <Link key={b.id} to="/objectifs/blocs">
              {b.nom}
            </Link>
          ))
        ) : (
          <Link to={`/objectifs/blocs?objectif=${objectif.id}`} className={styles.rattacher}>
            Rattacher un bloc
          </Link>
        )}
        {pavillons.length > 0 && (
          <span className={styles.legende} aria-hidden="true">
            {survolee
              ? majuscule(phrase(survolee))
              : `${faites} ${faites > 1 ? 'séances faites' : 'séance faite'} sur ${comptees.length}${
                  prochaine ? `, prochaine : ${prochaine.titre}` : ''
                }`}
          </span>
        )}
      </div>
      {xAujourdhui !== null && (
        <p
          className={styles.aujourdhui}
          // L'échéance est là : le mot passe à gauche de la lampe, qui le rendrait illisible.
          data-pres={(enCours && lampe(ecran)[0] - xAujourdhui < 110 * ecran.u) || undefined}
          style={{ transform: `translate(${xAujourdhui}px, ${y(xAujourdhui)}px)` }}
        >
          <Fanal />
          <span>aujourd’hui</span>
        </p>
      )}
      <ol className={styles.pavillons}>
        {pavillons.map((p, i) => (
          <li
            key={p.cle}
            data-etat={p.etat}
            data-prochaine={p === prochaine || undefined}
            style={{
              ['--px' as string]: `${p.px}px`,
              ['--py' as string]: `${p.py}px`,
              ['--rang' as string]: Math.min(i, 12),
            }}
            onPointerEnter={() => setSurvolee(p)}
            onPointerLeave={() => setSurvolee(null)}
          >
            {p.etat === 'retard' ? (
              <i />
            ) : (
              <Plaque type={p.type ?? 'force'} faite={p.etat === 'faite'} className={styles.plaque} />
            )}
            <span className="sr-only">
              {p.type ? `${TYPES_SEANCE[p.type]}, ` : ''}
              {phrase(p)}
            </span>
            {legendes.has(p.cle) && (
              <span className={styles.date} aria-hidden="true">
                {legendes.get(p.cle)}
              </span>
            )}
          </li>
        ))}
      </ol>
    </section>
  )
}
