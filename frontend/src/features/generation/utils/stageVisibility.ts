/** Etapas que existen en el contrato pero todavía no aportan estado a la UI. */
export const HIDDEN_STAGE_KEYS: ReadonlySet<string> = new Set(['p7']);

/** Quita las etapas ocultas conservando el orden y el tipo. */
export const visibleStages = <T extends { id: string }>(stages: T[]): T[] =>
  stages.filter((stage) => !HIDDEN_STAGE_KEYS.has(stage.id));
