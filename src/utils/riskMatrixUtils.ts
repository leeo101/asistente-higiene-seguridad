export type ControlHierarchy =
  | 'eliminacion'
  | 'sustitucion'
  | 'ingenieria'
  | 'administrativo'
  | 'epp';

export interface RiskMatrixRow {
  id: number | string;
  task: string;
  hazardType: string;
  hazard: string;
  probableEffect: string;
  exposedCount: number;
  /** Probabilidad final/evaluada (1–5). Si hay riesgo inicial, representa la probabilidad residual. */
  probability: number;
  /** Severidad final/evaluada (1–5). Si hay riesgo inicial, representa la severidad residual. */
  severity: number;
  /** Probabilidad inicial antes de controles (1–5, opcional para compatibilidad con matrices anteriores) */
  initialProbability?: number;
  /** Severidad inicial antes de controles (1–5, opcional para compatibilidad con matrices anteriores) */
  initialSeverity?: number;
  /** Jerarquía de control ISO 45001 (opcional) */
  controlHierarchy?: ControlHierarchy;
  controls: string;
}

export interface RiskLevelInfo {
  key: 'bajo' | 'medio' | 'alto' | 'critico';
  label: 'BAJO' | 'MEDIO' | 'ALTO' | 'CRÍTICO';
  shortDesc: string;
  actionDesc: string;
  score: number;
  bg: string;
  color: string;
  border: string;
  cellBg: string;
  cellText: string;
}

export const PROBABILITY_SCALE = [
  { level: 1, short: 'P1', name: 'Muy Baja', full: 'Muy Baja / Raro', desc: 'Solo en circunstancias excepcionales' },
  { level: 2, short: 'P2', name: 'Baja', full: 'Baja / Improbable', desc: 'Podría ocurrir alguna vez' },
  { level: 3, short: 'P3', name: 'Media', full: 'Media / Posible', desc: 'Puede ocurrir ocasionalmente' },
  { level: 4, short: 'P4', name: 'Alta', full: 'Alta / Probable', desc: 'Ocurrirá en la mayoría de los casos' },
  { level: 5, short: 'P5', name: 'Muy Alta', full: 'Muy Alta / Casi Seguro', desc: 'Se espera que ocurra con frecuencia' },
] as const;

export const SEVERITY_SCALE = [
  { level: 1, short: 'S1', name: 'Insignif.', full: 'Insignificante', desc: 'Sin lesión o primeros auxilios mínimos' },
  { level: 2, short: 'S2', name: 'Menor', full: 'Menor / Leve', desc: 'Lesión leve sin pérdida de días' },
  { level: 3, short: 'S3', name: 'Moderado', full: 'Moderada', desc: 'Lesión con días perdidos / atención médica' },
  { level: 4, short: 'S4', name: 'Mayor', full: 'Mayor / Grave', desc: 'Incapacidad permanente o lesión grave' },
  { level: 5, short: 'S5', name: 'Catastróf.', full: 'Catastrófica', desc: 'Fatalidad o múltiples incapacidades' },
] as const;

export const CONTROL_HIERARCHY_OPTIONS: {
  id: ControlHierarchy;
  label: string;
  shortLabel: string;
  badgeColor: string;
  desc: string;
}[] = [
  { id: 'eliminacion', label: '1. Eliminación', shortLabel: 'ELIMINACIÓN', badgeColor: '#059669', desc: 'Suprimir físicamente el peligro' },
  { id: 'sustitucion', label: '2. Sustitución', shortLabel: 'SUSTITUCIÓN', badgeColor: '#10b981', desc: 'Reemplazar por proceso o sustancia más segura' },
  { id: 'ingenieria', label: '3. Ingeniería', shortLabel: 'INGENIERÍA', badgeColor: '#0284c7', desc: 'Resguardos, barandas, extracción, enclavamientos' },
  { id: 'administrativo', label: '4. Administrativo', shortLabel: 'ADMINISTRATIVO', badgeColor: '#d97706', desc: 'PTS, permisos, señalización, rotación, capacitación' },
  { id: 'epp', label: '5. EPP', shortLabel: 'EPP', badgeColor: '#dc2626', desc: 'Última barrera: arnés, casco, guantes, protección' },
];

export const RISK_LEGEND_5X5 = [
  {
    key: 'bajo' as const,
    range: '1 – 4',
    label: 'BAJO',
    desc: 'Riesgo tolerable. Mantener controles existentes.',
    bg: '#dcfce7',
    color: '#15803d',
    border: '#86efac',
  },
  {
    key: 'medio' as const,
    range: '5 – 9',
    label: 'MEDIO',
    desc: 'Requiere seguimiento y medidas de control programadas.',
    bg: '#fef9c3',
    color: '#a16207',
    border: '#fde047',
  },
  {
    key: 'alto' as const,
    range: '10 – 16',
    label: 'ALTO',
    desc: 'Prioritario. Aplicar controles antes de continuar.',
    bg: '#ffedd5',
    color: '#c2410c',
    border: '#fdba74',
  },
  {
    key: 'critico' as const,
    range: '17 – 25',
    label: 'CRÍTICO',
    desc: 'Intolerable. Detener tarea y aplicar acción inmediata.',
    bg: '#fee2e2',
    color: '#b91c1c',
    border: '#fca5a5',
  },
];

export function clampRiskValue(val: number): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 1) return 1;
  if (n > 5) return 5;
  return Math.round(n);
}

/**
 * Calcula el nivel de riesgo ISO 45001 (escala 5x5: 1 a 25).
 * Compatible con matrices legacy 4x4 (1 a 16).
 */
export function getRiskLevel5x5(probability: number, severity: number): RiskLevelInfo {
  const p = clampRiskValue(probability);
  const s = clampRiskValue(severity);
  const score = p * s;

  if (score <= 4) {
    return {
      key: 'bajo',
      label: 'BAJO',
      shortDesc: 'Tolerable',
      actionDesc: 'Mantener controles existentes',
      score,
      bg: '#dcfce7',
      color: '#15803d',
      border: '#86efac',
      cellBg: '#16a34a',
      cellText: '#ffffff',
    };
  }
  if (score <= 9) {
    return {
      key: 'medio',
      label: 'MEDIO',
      shortDesc: 'Moderado',
      actionDesc: 'Requiere control y seguimiento',
      score,
      bg: '#fef9c3',
      color: '#a16207',
      border: '#fde047',
      cellBg: '#eab308',
      cellText: '#1e293b',
    };
  }
  if (score <= 16) {
    return {
      key: 'alto',
      label: 'ALTO',
      shortDesc: 'Importante',
      actionDesc: 'Aplicar controles prioritarios',
      score,
      bg: '#ffedd5',
      color: '#c2410c',
      border: '#fdba74',
      cellBg: '#ea580c',
      cellText: '#ffffff',
    };
  }
  return {
    key: 'critico',
    label: 'CRÍTICO',
    shortDesc: 'Intolerable',
    actionDesc: 'Detener tarea — acción inmediata',
    score,
    bg: '#fee2e2',
    color: '#b91c1c',
    border: '#fca5a5',
    cellBg: '#dc2626',
    cellText: '#ffffff',
  };
}

export function getControlHierarchyInfo(id?: string) {
  return CONTROL_HIERARCHY_OPTIONS.find((c) => c.id === id) || null;
}

export function summarizeRiskRows(rows: RiskMatrixRow[]) {
  const counts = { bajo: 0, medio: 0, alto: 0, critico: 0, total: rows.length };
  for (const r of rows) {
    const lv = getRiskLevel5x5(r.probability, r.severity);
    counts[lv.key] += 1;
  }
  return counts;
}
