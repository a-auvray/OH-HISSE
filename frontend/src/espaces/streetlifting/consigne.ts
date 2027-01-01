/** Une consigne de programme, rangée pour être lue. Le texte importé, lui, reste enregistré tel quel. */
export interface ConsigneLue {
  /** Quand le programme la prévoyait, dans ses mots : « Mar. 8 ou mer. 9 déc. ». */
  quand: string | null
  lieu: string | null
  /** Le genre d'effort : « Lourd pronation », « Test 1RM ». */
  intention: string | null
  /** Ce qu'il y a à faire. */
  travail: string
}

/** « LOURD pronation » → « Lourd pronation » ; les sigles (PDC, 1RM, RPE) restent des sigles. */
const sansCrier = (texte: string) => {
  const doux = texte.replace(/\p{Lu}{4,}/gu, (mot) => mot.toLowerCase())
  return doux.charAt(0).toUpperCase() + doux.slice(1)
}

/** « 4×6 @ 12,5 kg » → « 4×6 à 12,5 kg », « 30x3 » → « 30×3 ». */
const typographier = (texte: string) =>
  texte
    .replaceAll("'", '’')
    .replace(/(\d)\s*[x*]\s*(?=\d)/g, '$1×')
    .replace(/\s*@\s*(?=\d)/g, ' à ')
    .trim()

/**
 * « 5 — Lun. 21 déc. | Salle | LOURD pronation : 3×1 @ 32,5 kg » : l'habitude des programmes préparés avec une IA,
 * quatre renseignements collés par des barres. Un texte écrit autrement est rendu entier, sans rien deviner.
 */
export function lireConsigne(texte: string): ConsigneLue {
  const morceaux = texte.split('|').map((m) => m.trim())
  if (morceaux.length !== 3 || morceaux.some((m) => !m))
    return { quand: null, lieu: null, intention: null, travail: typographier(texte) }
  const [quand, lieu, reste] = morceaux as [string, string, string]
  const coupe = reste.indexOf(' : ')
  return {
    quand: typographier(quand.replace(/^\d+\s*[—–-]\s*/, '')),
    lieu: typographier(lieu),
    intention: coupe > 0 ? typographier(sansCrier(reste.slice(0, coupe))) : null,
    travail: typographier(coupe > 0 ? reste.slice(coupe + 3) : reste),
  }
}
