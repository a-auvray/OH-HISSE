import { type CSSProperties, useEffect, useLayoutEffect, useRef } from 'react'

import { Pochoir } from '../../pieces/Pochoir'
import { toiser } from '../../pieces/rouleau'
import { type Etat, type Exo, frappable, type Nombre } from './ecriture'
import { hautDe, type Morceau, morceauxDe, resserrer } from './miseEnPage'
import { direExo, nomDuNombre, rangDe, TEINTES } from './mots'
import styles from './Saisie.module.css'
import type { Ecriture } from './useEcriture'

const placeDe = (m: Morceau, corps: number, mot: number): CSSProperties => ({
  fontSize: `${(corps * m.taille).toFixed(2)}px`,
  marginRight: `${(corps * mot * m.apres).toFixed(1)}px`,
})

/** Une phrase au repos : on la touche pour la reprendre, au nombre qu'on a touché. */
export function PhraseAuRepos({
  etat,
  exo,
  corps,
  large,
  reprendre,
}: {
  etat: Etat
  exo: Exo
  corps: number
  large: number
  reprendre?: (champ: Nombre | null) => void
}) {
  const [haut, bas] = morceauxDe(etat, exo, false, null)
  const morceaux = [...haut.map((m, i) => (i === haut.length - 1 ? { ...m, apres: 0.25 } : m)), ...bas]
  const taille = resserrer(morceaux, corps, 1, large)
  // Tout y est encore proposé : ses mots restent en retrait, seuls les nombres dits sont en couleur.
  const dite = morceaux.some((m) => m.lu?.peint)
  const mots = morceaux.map((m) => (
    <span
      key={m.cle}
      data-f={m.cle}
      data-nombre={m.nombre}
      style={placeDe(m, taille, 1)}
      className={styles.morceau}
    >
      <Pochoir
        texte={m.texte}
        peint={m.lu ? m.lu.peint : true}
        couleur={
          m.teinte || m.lu?.peint
            ? TEINTES[exo.module]
            : m.lu || dite
              ? 'var(--blanc-voile)'
              : 'var(--retrait)'
        }
        muet
      />
    </span>
  ))
  if (!reprendre)
    return (
      <p className={styles.repos}>
        <span className="sr-only">{direExo(exo)}</span>
        {mots}
      </p>
    )
  return (
    <button
      type="button"
      className={styles.repos}
      aria-label={`Reprendre : ${direExo(exo)}`}
      onClick={(e) => {
        const touche = (e.target as HTMLElement).closest<HTMLElement>('[data-nombre]')
        reprendre((touche?.dataset.nombre as Nombre | undefined) ?? null)
      }}
    >
      {mots}
    </button>
  )
}

/** La phrase qu'on écrit : ses nombres se tapent, se poussent et se touchent. */
export function PhraseActive({
  exo,
  ecriture,
  corps,
  valider,
}: {
  exo: Exo
  ecriture: Ecriture
  corps: number
  valider: () => void
}) {
  const { etat, ou, frappe } = ecriture
  const lignes = morceauxDe(etat, exo, true, ou?.serie ?? null)
  const boite = useRef<HTMLDivElement>(null)
  const corde = useRef<HTMLElement>(null)

  // La corde s'amarre sous le mot actif ; la scène l'y fait glisser.
  useLayoutEffect(() => {
    const ici = boite.current?.querySelector<HTMLElement>('[data-amarre]')
    const i = corde.current
    if (!ici || !i || !boite.current) return
    const cadre = boite.current.getBoundingClientRect()
    // Pas le rectangle animé : la place au repos.
    let x = 0
    let y = 0
    for (
      let el: HTMLElement | null = ici;
      el && el !== boite.current;
      el = el.offsetParent as HTMLElement | null
    ) {
      x += el.offsetLeft
      y += el.offsetTop
    }
    if (!cadre.width) return
    i.style.left = `${x}px`
    i.style.top = `${y + ici.offsetHeight * 0.89}px`
    i.style.width = `${ici.offsetWidth}px`
  })

  return (
    <div className={styles.phrase} ref={boite} role="group" aria-label={direExo(exo)}>
      {lignes.map((ligne, k) => (
        <div key={k} className={styles.vers} style={{ height: `${(corps * hautDe(ligne)).toFixed(1)}px` }}>
          {ligne.map((m) => {
            const amarre = ou?.champ === (m.nombre ?? m.ouvre)
            return (
              <span
                key={m.cle}
                data-f={m.cle}
                data-amarre={(m.nombre || m.ouvre) && amarre ? '' : undefined}
                className={styles.morceau}
                style={placeDe(m, corps, 0.5)}
              >
                {m.nombre ? (
                  <Chiffre
                    morceau={m}
                    nombre={m.nombre}
                    exo={exo}
                    ecriture={ecriture}
                    frappe={amarre ? frappe : null}
                    valider={valider}
                  />
                ) : m.ouvre ? (
                  <button
                    type="button"
                    className={styles.ouvre}
                    aria-expanded={amarre}
                    aria-label={`${m.ouvre === 'nom' ? 'Exercice' : 'Méthode'} : ${m.texte}`}
                    onClick={() => ecriture.ouvrir(m.ouvre!)}
                  >
                    <Pochoir texte={m.texte} muet />
                  </button>
                ) : (
                  <span aria-hidden="true">
                    <Pochoir texte={m.texte} {...(m.teinte && { couleur: TEINTES[exo.module] })} />
                  </span>
                )}
              </span>
            )
          })}
        </div>
      ))}
      <i ref={corde} className={styles.amarre} data-f="amarre" aria-hidden="true" />
    </div>
  )
}

/** Ce que vaut un cran de molette : un pavé tactile envoie des dizaines de petits pas. */
const MOLETTE = 50

function Chiffre({
  morceau: { lu, texte },
  nombre,
  exo,
  ecriture,
  frappe,
  valider,
}: {
  morceau: Morceau
  nombre: Nombre
  exo: Exo
  ecriture: Ecriture
  frappe: string | null
  valider: () => void
}) {
  const { ou } = ecriture
  const ici = ou?.champ === nombre
  const signe = nombre === 'lest' && !exo.exercice.charge_externe ? '+' : ''
  const ecrit = lu?.valeur === null || !lu ? '' : lu.texte
  const montre = frappe === null ? texte : frappe === '' ? `${signe}?` : signe + frappe
  const peint = frappe === null ? !!lu?.peint : frappe !== '' && !!lu?.peint
  const champ = useRef<HTMLInputElement>(null)

  const pousser = useRef(ecriture.pousser)
  useLayoutEffect(() => {
    pousser.current = ecriture.pousser
  })
  useEffect(() => {
    const el = champ.current
    if (!el || !ici) return
    let reste = 0
    const rouler = (e: WheelEvent) => {
      e.preventDefault()
      reste += e.deltaY
      if (Math.abs(reste) < MOLETTE) return
      pousser.current(reste < 0 ? 1 : -1)
      reste = 0
    }
    el.addEventListener('wheel', rouler, { passive: false })
    return () => el.removeEventListener('wheel', rouler)
  }, [ici])

  const viser = () => {
    if (ou && !ici)
      ecriture.viser({ ...ou, champ: nombre, ...(ou.serie && nombre !== 'series' && { entree: nombre }) })
  }
  const unite = nombre === 'lest' ? ' kg' : nombre === 'duree' ? ' secondes' : ''
  return (
    <span className={styles.chiffre}>
      <Pochoir
        texte={montre}
        peint={peint}
        couleur={TEINTES[exo.module]}
        contour={ici ? TEINTES[exo.module] : 'var(--blanc-voile)'}
        muet
      />
      <input
        ref={champ}
        type="text"
        role="spinbutton"
        inputMode={nombre === 'lest' || nombre === 'effort' ? 'decimal' : 'numeric'}
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="next"
        data-ici={ici || undefined}
        aria-label={
          nomDuNombre(nombre, exo.exercice) +
          (ou?.serie && exo.groupe ? `, ${rangDe(exo.groupe, ou.serie)}` : '')
        }
        aria-valuenow={lu?.valeur ?? undefined}
        aria-valuetext={ecrit ? `${ecrit}${unite}${lu?.peint ? '' : ', proposé'}` : 'à dire'}
        style={{ paddingLeft: signe && `${toiser(signe).toFixed(3)}em` }}
        value={frappe ?? ecrit}
        onChange={(e) => {
          if (frappable(nombre, e.target.value)) ecriture.frapper(e.target.value)
        }}
        onFocus={(e) => {
          e.currentTarget.select()
          viser()
        }}
        // Déjà au clavier : le navigateur poserait un curseur dans le nombre, et « 6 » tapé sur 5 donnerait 56.
        onMouseDown={(e) => {
          if (document.activeElement === e.currentTarget) e.preventDefault()
        }}
        onClick={(e) => e.currentTarget.select()}
        onBlur={() => ici && frappe !== null && ecriture.finirFrappe()}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return
          if (e.key === 'Enter') {
            e.preventDefault()
            if (e.repeat) return
            if (e.ctrlKey || e.metaKey) valider()
            else ecriture.garderEtSuivre()
          } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault()
            ecriture.pousser(e.key === 'ArrowUp' ? 1 : -1)
          } else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && frappe === null && !e.shiftKey) {
            e.preventDefault()
            ecriture.suivre(e.key === 'ArrowRight' ? 1 : -1)
          } else if (e.key === 'Escape') {
            e.preventDefault()
            e.stopPropagation()
            ecriture.renoncer()
          }
        }}
      />
    </span>
  )
}
