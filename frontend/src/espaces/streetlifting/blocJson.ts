export type LectureBloc = { ok: true; valeur: unknown } | { ok: false; message: string }

/**
 * Lit le JSON d'un bloc tel qu'on le colle : avec ses guillemets « droits » ou typographiques, entouré de
 * ```json … ``` ou de phrases, avec des commentaires ou une virgule en trop (ce que produit un assistant
 * ou un éditeur de texte). Le texte est d'abord lu tel quel ; il n'est nettoyé que s'il ne passe pas.
 */
export function lireBlocJson(texte: string): LectureBloc {
  const brut = texte.replace(/^﻿/, '').trim()
  if (!brut) return { ok: false, message: 'Rien à importer : colle le JSON du bloc.' }

  const premiere = essayer(brut)
  if (premiere.ok) return premiere

  let propre = brut
  const cloture = propre.match(/```[a-zA-Z]*\s*([\s\S]*?)```/)
  if (cloture?.[1]) propre = cloture[1]
  propre = propre.replace(/[“”„]/g, '"')
  const debut = propre.indexOf('{')
  const fin = propre.lastIndexOf('}')
  if (debut !== -1 && fin > debut) propre = propre.slice(debut, fin + 1)
  propre = retirerCommentairesEtVirgules(propre)

  const seconde = essayer(propre)
  if (seconde.ok) return seconde
  // On annonce l'erreur du texte nettoyé : sa position est celle que la personne voit après correction.
  return { ok: false, message: decrire(seconde.message, propre) }
}

function essayer(texte: string): LectureBloc {
  try {
    const valeur: unknown = JSON.parse(texte)
    if (valeur === null || typeof valeur !== 'object' || Array.isArray(valeur)) {
      return {
        ok: false,
        message: 'Le bloc doit être un objet JSON : { "nom": …, "type": …, "seances": […] }.',
      }
    }
    return { ok: true, valeur }
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : String(e) }
  }
}

/** Ajoute « ligne L, colonne C » à l'erreur du navigateur quand elle donne une position. */
function decrire(message: string, texte: string): string {
  const position = /position (\d+)/.exec(message)?.[1]
  if (position === undefined) return `JSON illisible : ${message}`
  const avant = texte.slice(0, Number(position))
  const ligne = avant.split('\n').length
  const colonne = avant.length - avant.lastIndexOf('\n')
  const extrait = texte.slice(Number(position), Number(position) + 24).split('\n')[0]
  return `JSON illisible à la ligne ${ligne}, colonne ${colonne}${extrait ? ` (« ${extrait} »)` : ''}.`
}

/** Retire les commentaires (// et blocs) et les virgules avant } ou ], sans toucher au contenu des chaînes. */
function retirerCommentairesEtVirgules(texte: string): string {
  let sortie = ''
  let i = 0
  while (i < texte.length) {
    const c = texte[i] as string
    if (c === '"') {
      let j = i + 1
      while (j < texte.length && texte[j] !== '"') j += texte[j] === '\\' ? 2 : 1
      sortie += texte.slice(i, j + 1)
      i = j + 1
    } else if (c === '/' && texte[i + 1] === '/') {
      while (i < texte.length && texte[i] !== '\n') i += 1
    } else if (c === '/' && texte[i + 1] === '*') {
      const fin = texte.indexOf('*/', i + 2)
      i = fin === -1 ? texte.length : fin + 2
    } else if (c === ',' && /^\s*[}\]]/.test(texte.slice(i + 1))) {
      i += 1
    } else {
      sortie += c
      i += 1
    }
  }
  return sortie
}
