import type { Succes } from '../../../succes/outils'
import { chemin, torons } from '../pieces/torons'
import styles from './Medaille.module.css'

/** Deux métaux seulement, l'acier et le laiton : la rareté se lit aux crans, à l'anneau et aux rayons. */
const METAL: Record<Succes['rarete'], { bord: 'acier' | 'laiton'; chiffre: 'acier' | 'laiton' }> = {
  commun: { bord: 'acier', chiffre: 'acier' },
  rare: { bord: 'laiton', chiffre: 'laiton' },
  epique: { bord: 'acier', chiffre: 'laiton' },
  mythique: { bord: 'laiton', chiffre: 'laiton' },
}

/** L'émail coulé dans le creux, par espace : clair en haut, profond en bas. */
const EMAUX: Record<Succes['categorie'], readonly [string, string]> = {
  streetlifting: ['#cf4427', '#6b160a'],
  marine: ['#1f7fb8', '#07304e'],
  vie_courante: ['#2f9572', '#0a3f31'],
  objectifs: ['#3b4a78', '#0d1430'],
  secret: ['#6d4fae', '#23123f'],
}

const LAITON = ['#fff3cb', '#dba94c', '#8c5d1d', '#f3d38a', '#9c6a24']
const ACIER = ['#ffffff', '#a9bac2', '#5b6d76', '#dbe5e9', '#71838c']

/** Les métaux et les émaux, une fois par page : chaque médaille y puise. */
export function Metaux() {
  const metal = (id: string, tons: string[]) => (
    <>
      <linearGradient id={`m-${id}`} x1="0.1" y1="0" x2="0.9" y2="1">
        {tons.map((c, i) => (
          <stop key={i} offset={[0, 0.3, 0.52, 0.7, 1][i]} stopColor={c} />
        ))}
      </linearGradient>
      <linearGradient id={`m-${id}-frappe`} x2="0" y2="1">
        <stop stopColor={tons[0]} />
        <stop offset="1" stopColor={tons[id === 'laiton' ? 1 : 3]} />
      </linearGradient>
    </>
  )
  return (
    <svg className={styles.metaux} width="0" height="0" aria-hidden="true">
      <defs>
        {metal('laiton', LAITON)}
        {metal('acier', ACIER)}
        {Object.entries(EMAUX).map(([id, [haut, bas]]) => (
          <radialGradient key={id} id={`m-${id}`} cx="0.36" cy="0.2" r="0.95">
            <stop stopColor={haut} />
            <stop offset="1" stopColor={bas} />
          </radialGradient>
        ))}
        <linearGradient id="m-arete" x1="0.2" y1="0" x2="0.8" y2="1">
          <stop stopColor="#fff" stopOpacity="0.95" />
          <stop offset="0.45" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#0b0702" stopOpacity="0.75" />
        </linearGradient>
        <linearGradient id="m-creux" x1="0.2" y1="0" x2="0.8" y2="1">
          <stop stopColor="#0b0702" stopOpacity="0.8" />
          <stop offset="0.55" stopColor="#0b0702" stopOpacity="0.1" />
          <stop offset="1" stopColor="#fff" stopOpacity="0.7" />
        </linearGradient>
        <linearGradient id="m-eclat">
          <stop stopColor="#fff" stopOpacity="0" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0.75" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
    </svg>
  )
}

const reduit = (k: number) => `translate(${50 - 50 * k} ${51 - 51 * k}) scale(${k})`

/** Le corps des chiffres frappés : ils remplissent le champ, quelle que soit leur longueur. */
const corps = (marque: string) => [0, 46, 44, 35, 28, 23][Math.min(5, [...marque].length)]!

/**
 * Un succès frappé dans le métal. Obtenu : une médaille épaisse, émaillée, qui prend la lumière. À gagner :
 * son moule en creux, dont le bord se remplit de laiton à mesure qu'on approche.
 */
export function Medaille({ succes, forme }: { succes: Succes; forme: string }) {
  const { categorie, rarete, marque, seuil, valeur } = succes
  const taille = corps(marque)
  const texte = { x: 50, y: 52, fontSize: taille, className: styles.marque }
  if (succes.obtenu_le === null) {
    const part = seuil ? Math.min(1, (valeur ?? 0) / seuil) : 0
    return (
      <svg className={styles.medaille} viewBox="-6 -14 112 124" aria-hidden="true" data-obtenu="false">
        <path className={styles.moule} d={forme} />
        {part > 0 && (
          <path
            className={styles.coulee}
            d={forme}
            pathLength={1}
            strokeDasharray={`${part} 1`}
            style={{ ['--part' as string]: part }}
          />
        )}
        <text {...texte}>{marque}</text>
      </svg>
    )
  }
  const { bord, chiffre } = METAL[rarete]
  const crans = rarete === 'epique' || rarete === 'mythique'
  return (
    <svg
      className={styles.medaille}
      viewBox="-6 -14 112 124"
      aria-hidden="true"
      data-obtenu="true"
      data-rarete={rarete}
    >
      <clipPath id={`c-${succes.id}`}>
        <path d={forme} />
      </clipPath>
      <path d={forme} transform="translate(4 10)" fill="#010a12" opacity="0.42" />
      <circle cx="50" cy="-3" r="7" fill="none" stroke={`url(#m-${bord})`} strokeWidth="4" />
      {rarete === 'mythique' && (
        <circle
          cx="50"
          cy="51"
          r="46"
          fill="none"
          stroke="url(#m-laiton)"
          strokeWidth="13"
          strokeDasharray="5 4.634"
        />
      )}
      {/* La tranche : l'épaisseur du métal. */}
      <path d={forme} transform="translate(0 4.5)" fill={bord === 'laiton' ? '#5e3a0e' : '#33434b'} />
      <path d={forme} fill={`url(#m-${bord})`} />
      <path d={forme} fill="none" stroke="url(#m-arete)" strokeWidth="1.8" />
      {crans && (
        <path
          d={forme}
          transform={reduit(0.9)}
          fill="none"
          stroke="#1b1206"
          strokeOpacity="0.55"
          strokeWidth="5"
          strokeDasharray="1.5 3.5"
        />
      )}
      <g transform={reduit(crans ? 0.76 : 0.82)}>
        <path d={forme} fill={`url(#m-${categorie})`} />
        <path d={forme} fill="none" stroke="url(#m-creux)" strokeWidth="3" />
      </g>
      {rarete !== 'commun' && (
        <path
          d={forme}
          transform={reduit(crans ? 0.66 : 0.71)}
          fill="none"
          stroke="url(#m-laiton)"
          strokeWidth="2"
        />
      )}
      <text {...texte} y={53.6} fill="#120602" fillOpacity="0.7">
        {marque}
      </text>
      <text {...texte} fill={`url(#m-${chiffre}-frappe)`}>
        {marque}
      </text>
      <g clipPath={`url(#c-${succes.id})`}>
        <rect
          className={styles.eclat}
          x="-20"
          y="-20"
          width="34"
          height="150"
          fill="url(#m-eclat)"
          transform="rotate(24)"
        />
      </g>
    </svg>
  )
}

/** Le bout de drisse d'une médaille : tendu entre deux clous, il ploie sous elle, plus bas si elle est rare. */
const POIDS: Record<Succes['rarete'], number> = { commun: 20, rare: 27, epique: 34, mythique: 41 }
const DRISSES = Object.fromEntries(
  Object.entries(POIDS).map(([rarete, bas]) => {
    const trace = Array.from({ length: 41 }, (_, i) => {
      const x = i * 5
      const t = 1 - Math.abs(x - 100) / 100
      return [x, 7 + (bas - 7) * (0.86 * t + 0.14 * t * (2 - t))] as const
    })
    return [rarete, { d: chemin(trace), ...torons(trace, 8) }]
  }),
) as Record<Succes['rarete'], { d: string; toron: string; eclat: string }>

export function Drisse({ rarete }: { rarete: Succes['rarete'] }) {
  const { d, toron, eclat } = DRISSES[rarete]
  return (
    <svg className={styles.drisse} viewBox="0 0 200 48" aria-hidden="true">
      <g fill="none">
        <path d={d} transform="translate(2 7)" stroke="#010a12" strokeOpacity="0.4" strokeWidth="7" />
        <path d={d} stroke="#5d3d18" strokeWidth="8" />
        <path d={toron} stroke="#d8ac69" strokeWidth="3.5" strokeLinecap="round" />
        <path d={eclat} stroke="#fbe6bd" strokeWidth="1.3" strokeLinecap="round" />
      </g>
      {[0, 200].map((x) => (
        <g key={x}>
          <circle cx={x + 1.5} cy="9.500" r="8" fill="#010a12" fillOpacity="0.4" />
          <circle cx={x} cy="7" r="7" fill="url(#m-laiton)" />
          <circle cx={x} cy="7" r="7" fill="none" stroke="url(#m-arete)" strokeWidth="1.2" />
        </g>
      ))}
    </svg>
  )
}
