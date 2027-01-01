/** De quoi savoir ce qu'une répétition d'un exercice fait soulever. */
export interface CeQuIlPorte {
  charge_externe?: boolean
  /** Les pompes et les squats ne soulèvent qu'une partie du poids du corps. */
  part_poids_du_corps?: number
}

/**
 * Les kilos hissés par une série, comme le serveur les compte (`evolution`, tonnage) : les répétitions fois la
 * charge, avec la part du poids du corps vraiment soulevée ; la barre seule pour une charge externe. `null` si la
 * charge ou le poids du corps est inconnu : rien n'est inventé.
 */
export function kilosHisses(
  reps: number,
  charge: number | null | undefined,
  exercice: CeQuIlPorte,
  poidsKg: number | null | undefined,
): number | null {
  const porte = exercice.charge_externe ? 0 : poidsKg ? poidsKg * (exercice.part_poids_du_corps ?? 1) : null
  return charge === null || charge === undefined || porte === null ? null : (porte + charge) * reps
}
