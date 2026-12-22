/** L'adresse de la séance du jour : l'espace, lui, s'ouvre sur le calendrier. */
export const SEANCE_DU_JOUR = '/streetlifting/seance-du-jour'

/** Onglets de l'espace, communs à tous les thèmes. */
export const ONGLETS = [
  { chemin: '/streetlifting', libelle: 'Calendrier', fin: true },
  { chemin: SEANCE_DU_JOUR, libelle: 'Séance du jour', fin: false },
  { chemin: '/streetlifting/saisie', libelle: 'Saisie', fin: false },
  { chemin: '/streetlifting/analyse', libelle: 'Analyse', fin: false },
] as const
