import styles from './Fonte.module.css'

/** Un vrai poids de fonte de marché : l'anneau, les pans coupés, la charge coulée dans la masse. */
export function Fonte({
  chiffre,
  unite,
  grosseur = 1,
  nom = `À hisser : ${chiffre} ${unite}`.trim(),
  className,
}: {
  chiffre: string
  unite: string
  /** De 0 à 1 : une charge plus légère est plus petite. */
  grosseur?: number
  nom?: string
  className?: string | undefined
}) {
  const corps = chiffre.length > 4 ? 46 : chiffre.length > 3 ? 56 : chiffre.length > 2 ? 66 : 80
  return (
    <svg
      className={[styles.fonte, className].filter(Boolean).join(' ')}
      viewBox="0 0 190 236"
      style={{ ['--grosseur' as string]: grosseur.toFixed(3) }}
      role="img"
      aria-label={nom}
    >
      <defs>
        <linearGradient id="fonte-face" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#8498a1" />
          <stop offset=".5" stopColor="#495b65" />
          <stop offset="1" stopColor="#26343d" />
        </linearGradient>
        <linearGradient id="fonte-dessus" x1="0" x2="1">
          <stop stopColor="#c6d3d5" />
          <stop offset="1" stopColor="#6d818a" />
        </linearGradient>
        <linearGradient id="fonte-ombre" x1="0" x2="1">
          <stop stopColor="#25323b" />
          <stop offset="1" stopColor="#101a22" />
        </linearGradient>
        <linearGradient id="fonte-anneau" x1="0" x2="1">
          <stop stopColor="#e6ecea" />
          <stop offset=".5" stopColor="#8b9ba2" />
          <stop offset="1" stopColor="#35444d" />
        </linearGradient>
      </defs>
      <path
        d="M95 4c-20 0-33 15-33 33s13 34 33 34 33-16 33-34S115 4 95 4Z"
        fill="none"
        stroke="url(#fonte-anneau)"
        strokeWidth="13"
      />
      <path
        d="M69 25q6-13 20-16"
        fill="none"
        stroke="#fff"
        strokeOpacity=".7"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path d="M80 3q15-9 30 0l-2 15q-13-6-26 0Z" fill="#d9b577" />
      <path
        d="M80 7q15-8 30 0M81 12q14-7 28 0M82 17q13-6 26 0"
        stroke="#7a5426"
        strokeWidth="2"
        fill="none"
      />
      <path d="M50 66 140 66 158 82 34 82Z" fill="url(#fonte-dessus)" />
      <path d="M34 82 158 82 171 214 21 214Z" fill="url(#fonte-face)" />
      <path d="M34 82 50 82 41 214 21 214Z" fill="#b4c3c7" opacity=".5" />
      <path d="M142 82 158 82 171 214 151 214Z" fill="url(#fonte-ombre)" />
      <path d="M21 214 171 214 160 230 34 230Z" fill="#121b22" />
      <path d="M34 82H158" stroke="#dfe8e6" strokeWidth="2.5" opacity=".75" />
      <path d="M58 98H134L142 200H50Z" fill="none" stroke="#0d171e" strokeOpacity=".28" strokeWidth="3" />
      <g textAnchor="middle" className={styles.gravure}>
        <text x="96" y="171" fontSize={corps} className={styles.creux}>
          {chiffre}
        </text>
        <text x="96" y="168" fontSize={corps}>
          {chiffre}
        </text>
        <text x="96" y="194" className={styles.unite}>
          {unite}
        </text>
      </g>
    </svg>
  )
}

/** Le même poids, seulement tracé : il attend d'être coulé. */
export function FonteTracee({ className }: { className?: string | undefined }) {
  return (
    <svg
      className={[styles.fonte, className].filter(Boolean).join(' ')}
      viewBox="0 0 190 236"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      aria-hidden="true"
    >
      <circle cx="95" cy="37" r="39.5" />
      <circle cx="95" cy="37" r="26.5" />
      {/* Des lignes de traçage : elles se croisent aux coins, comme à la règle. */}
      <path d="M44 66H146M26 82H166M14 214H178M27 230H167" />
      <path d="M53 63 31 85M137 63 161 85M35 74 20 222M157 74 172 222M17 210 37 233M175 210 157 233" />
      <path d="M58 98H134L142 200H50Z" opacity=".55" />
    </svg>
  )
}
