import { api } from '../../../../api/client'

/**
 * La séance qui vient d'être enregistrée. Le calendrier la peint sous les yeux à la visite suivante, une
 * seule fois ; au bout d'un quart d'heure, ce n'est plus une nouvelle.
 */
const FRAICHEUR = 15 * 60_000
let derniere: { id: number; date: string; quand: number } | null = null

export function noter(seance: { id: number; date: string }): void {
  derniere = { id: seance.id, date: seance.date, quand: Date.now() }
}

/** La séance à peindre en arrivant, sans la retirer : un premier rendu peut être refait. */
export const aPeindre = (): { id: number; date: string } | null =>
  derniere && Date.now() - derniere.quand < FRAICHEUR ? derniere : null

export function oublier(): void {
  derniere = null
}

// La saisie enregistre, le calendrier l'apprend ici : aucune des deux pages n'a à connaître l'autre.
api.use({
  onResponse({ request, response }) {
    if (!response.ok || !['POST', 'PUT'].includes(request.method)) return
    if (!/^\/api\/streetlifting\/seances(\/\d+)?$/.test(new URL(request.url).pathname)) return
    void response
      .clone()
      .json()
      .then((s: { id?: unknown; date?: unknown }) => {
        if (typeof s?.id === 'number' && typeof s.date === 'string') noter({ id: s.id, date: s.date })
      })
      .catch(() => undefined)
  },
})
