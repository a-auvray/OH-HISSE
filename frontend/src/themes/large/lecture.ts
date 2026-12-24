/** « Traction lestée » → « Traction » : la charge, écrite à côté, dit déjà le lest. */
export function nomCourt(exercice: string): string {
  return exercice.replace(/\s+lestée?s?$/iu, '')
}
