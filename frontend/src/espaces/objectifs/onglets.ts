/** Onglets de l'espace, communs à tous les thèmes : les caps, les programmes qui y mènent, les max faits. */
export const ONGLETS = [
  { chemin: '/objectifs', libelle: 'Objectifs', fin: true },
  { chemin: '/objectifs/blocs', libelle: 'Blocs', fin: false },
  { chemin: '/objectifs/max', libelle: 'Max', fin: false },
] as const
