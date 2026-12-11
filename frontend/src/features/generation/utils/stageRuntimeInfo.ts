/**
 * Resumen legible del `runtime_info` de cada etapa. Las claves son las que publica el backend
 * (`ai_service/pipeline/stages/pX_*.py`); una clave ausente no aporta línea y una etapa
 * desconocida no aporta nada. P7 aún es stub: no tiene métricas.
 */
type RuntimeInfo = Record<string, unknown> | undefined;

const num = (info: RuntimeInfo, key: string): number | undefined => {
  const value = info?.[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
};

const joinParts = (parts: Array<string | undefined>): string[] => {
  const present = parts.filter((part): part is string => part !== undefined);
  return present.length > 0 ? [present.join(' · ')] : [];
};

function p1(info: RuntimeInfo): string[] {
  const lines: string[] = [];
  const identified = num(info, 'stories_identified');
  if (identified !== undefined) lines.push(`${identified} HU identificadas`);
  lines.push(
    ...joinParts([
      num(info, 'valid_count') !== undefined ? `${num(info, 'valid_count')} válidas` : undefined,
      num(info, 'warning_count') !== undefined
        ? `${num(info, 'warning_count')} con advertencias`
        : undefined,
      num(info, 'invalid_count') !== undefined ? `${num(info, 'invalid_count')} inválidas` : undefined,
    ]),
  );
  return lines;
}

function p2(info: RuntimeInfo): string[] {
  const lines: string[] = [];
  const processed = num(info, 'stories_processed');
  if (processed !== undefined) lines.push(`${processed} HU procesadas`);
  const requirements = num(info, 'requirements_count');
  if (requirements !== undefined) lines.push(`${requirements} RF extraídos`);
  const batches = num(info, 'batches');
  if (batches !== undefined) lines.push(`${batches} lotes al modelo`);
  return lines;
}

function p3(info: RuntimeInfo): string[] {
  const requirements = num(info, 'requirements_count');
  return requirements === undefined ? [] : [`${requirements} RF vectorizados`];
}

function p4(info: RuntimeInfo): string[] {
  const lines: string[] = [];
  const clusters = num(info, 'clusters');
  if (clusters !== undefined) lines.push(`${clusters} clusters`);
  const unassigned = num(info, 'unassigned');
  if (unassigned !== undefined) lines.push(`${unassigned} RF sin cluster`);
  return lines;
}

function p5(info: RuntimeInfo): string[] {
  const lines: string[] = [];
  const units = num(info, 'units');
  if (units !== undefined) lines.push(`${units} unidades de contexto`);
  const covered = num(info, 'requirements_covered');
  if (covered !== undefined) lines.push(`${covered} RF cubiertos`);
  return lines;
}

function p6(info: RuntimeInfo): string[] {
  const lines: string[] = [];
  const succeeded = num(info, 'units_succeeded');
  const units = num(info, 'units');
  if (succeeded !== undefined || units !== undefined) {
    lines.push(`${succeeded ?? 0}/${units ?? '?'} unidades con casos`);
  }
  const cases = num(info, 'test_cases_count');
  if (cases !== undefined) lines.push(`${cases} casos generados`);
  const failed = num(info, 'units_failed');
  if (failed !== undefined && failed > 0) lines.push(`${failed} unidades fallidas`);
  return lines;
}

const FORMATTERS: Record<string, (info: RuntimeInfo) => string[]> = {
  p1,
  p2,
  p3,
  p4,
  p5,
  p6,
};

/** Líneas de conteo de una etapa; `[]` cuando no hay nada que mostrar. */
export function formatStageCounts(key: string, runtimeInfo: RuntimeInfo): string[] {
  const format = FORMATTERS[key];
  return format ? format(runtimeInfo) : [];
}
