import { Depliant } from '../../commun/Depliant'

const typographier = (texte: string) => texte.replaceAll("'", '’')
const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/**
 * Pourquoi cette charge : ce qui change tient sur une ligne (« 5 % de moins que ton programme »), les causes
 * et la charge d'origine sont dessous. Une raison qui se suffit s'écrit sans rien à ouvrir.
 */
export function RaisonsDeCharge({
  exercice,
  raisons,
  className,
}: {
  exercice: string
  raisons: readonly string[]
  className?: string | undefined
}) {
  const [premiere, ...autres] = raisons
  if (!premiere) return null
  const [fait = premiere, ...causes] = premiere.split(' : ')
  const dessous = [...(causes.length > 0 ? [majuscule(causes.join(' : '))] : []), ...autres]
  if (dessous.length === 0) return <p className={className}>{typographier(fait)}</p>
  return (
    <Depliant titre="Pourquoi" apercu={typographier(fait)} {...(className ? { className } : {})}>
      <ul aria-label={`Pourquoi cette charge, ${exercice}`}>
        {dessous.map((r) => (
          <li key={r}>{typographier(r)}</li>
        ))}
      </ul>
    </Depliant>
  )
}
