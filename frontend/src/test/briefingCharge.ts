/**
 * Les réponses d'un briefing dont l'objectif principal et le premier exercice sont,
 * selon `charge_externe`, un développé couché (charge à la barre) ou une traction (lest).
 */
export function reponsesBriefing(charge_externe: boolean) {
  const seance = {
    bloc: { id: 1, nom: 'Force', type: 'force', numero: 3, total: 12, rang_modele: 0 },
    nom: 'A — Poussée',
    poids: { kg: 74.2, a_jour: true },
    propositions: [
      {
        exercice_id: 4,
        exercice: charge_externe ? 'Développé couché' : 'Traction',
        series: 5,
        reps: 5,
        rpe_cible: 8,
        lest_kg: charge_externe ? 140 : 32.5,
        charge_externe,
        justifications: [],
      },
    ],
  }
  const objectif = {
    id: 1,
    titre: charge_externe ? 'Développé couché à 140 kg' : 'Traction à +55 kg',
    type: 'max',
    exercice_id: 4,
    exercice: charge_externe ? 'Développé couché' : 'Traction',
    valeur_cible_kg: charge_externe ? 140 : 55,
    date_cible: '2027-03-01',
    principal: true,
    statut: 'en_cours',
    charge_externe,
    jours_restants: 90,
    progression: {
      e1rm_lest_kg: charge_externe ? 120 : 42,
      le: '2026-12-01',
      pourcentage: charge_externe ? 86 : 76,
      cible_atteinte: false,
    },
  }
  return async (requete: RequestInfo | URL) => {
    const url = requete instanceof Request ? requete.url : String(requete)
    if (url.includes('/seance-du-jour')) return Response.json(seance)
    if (url.includes('/api/objectifs')) return Response.json([objectif])
    return Response.json({ detail: 'Introuvable.' }, { status: 404 })
  }
}
