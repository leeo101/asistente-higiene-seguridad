import type { RARSurvey, WorkerExposure } from '../types/rar';
import { calculateRARStats, validateCuilFormat } from './rarCatalog';

export type RarValidityStatus = 'valid' | 'expiring' | 'expired' | 'unknown';

export interface RarValidityEvaluation {
  status: RarValidityStatus;
  diffDays: number | null;
  label: string;
}

function parseLocalMidday(dateStr?: string): Date | null {
  if (!dateStr) return null;
  const s = String(dateStr).trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (iso) {
    return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]), 12, 0, 0);
  }
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function formatRarLocalDate(dateStr?: string): string {
  const d = parseLocalMidday(dateStr);
  return d ? d.toLocaleDateString('es-AR') : '-';
}

export function getLocalDatePlusYears(years: number, referenceDate: Date = new Date()): string {
  const d = new Date(
    referenceDate.getFullYear() + years,
    referenceDate.getMonth(),
    referenceDate.getDate(),
    12,
    0,
    0
  );
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function evaluateRarValidity(
  fechaVigenciaHasta?: string,
  referenceDate: Date = new Date()
): RarValidityEvaluation {
  const exp = parseLocalMidday(fechaVigenciaHasta);
  if (!exp) return { status: 'unknown', diffDays: null, label: 'Sin vigencia' };

  const refMid = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
    12,
    0,
    0
  );
  const diffDays = Math.ceil((exp.getTime() - refMid.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    return { status: 'expired', diffDays, label: `Vencida (${Math.abs(diffDays)}d)` };
  }
  if (diffDays <= 30) {
    return { status: 'expiring', diffDays, label: `Vence en ${diffDays}d` };
  }
  return { status: 'valid', diffDays, label: 'Vigente' };
}

export interface RarValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  duplicateCuils: string[];
  invalidCuils: string[];
}

export function validateRarWorkers(trabajadores: WorkerExposure[]): RarValidationResult {
  const list = Array.isArray(trabajadores) ? trabajadores : [];
  const errors: string[] = [];
  const warnings: string[] = [];
  const duplicateCuils: string[] = [];
  const invalidCuils: string[] = [];

  if (list.length === 0) {
    errors.push('Debe registrar al menos un trabajador en la nómina RAR.');
  }

  const seenCuils = new Set<string>();
  list.forEach((w, idx) => {
    const rowLabel = w.nombre?.trim() || `Fila #${idx + 1}`;
    if (!w.nombre || !w.nombre.trim()) {
      errors.push(`El trabajador #${idx + 1} no tiene Apellido y Nombre.`);
    }
    const cleanCuil = String(w.cuil || '').replace(/\D/g, '');
    if (!cleanCuil) {
      warnings.push(`${rowLabel} no tiene CUIL cargado.`);
    } else {
      if (!validateCuilFormat(w.cuil)) {
        invalidCuils.push(w.cuil);
        warnings.push(`CUIL con formato inválido en ${rowLabel} (${w.cuil}).`);
      }
      if (seenCuils.has(cleanCuil)) {
        duplicateCuils.push(w.cuil);
        errors.push(`CUIL duplicado en la nómina: ${w.cuil} (${rowLabel}).`);
      }
      seenCuils.add(cleanCuil);
    }
  });

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    duplicateCuils,
    invalidCuils,
  };
}

export function filterRarByCompany<T extends RARSurvey & { companyId?: string }>(
  surveys: T[],
  activeCompany?: { id?: string; name?: string } | null
): T[] {
  const list = Array.isArray(surveys) ? surveys : [];
  if (!activeCompany) return list;
  const targetId = String(activeCompany.id || '').trim();
  const targetName = String(activeCompany.name || '').trim().toLowerCase();

  return list.filter((s) => {
    if (targetId && s.companyId) return String(s.companyId) === targetId;
    const rs = String(s.razonSocial || '').trim().toLowerCase();
    return !rs || (targetName && rs.includes(targetName)) || s.id === 'RAR-SAMPLE-01';
  });
}

export function hasRarCriticalFindings(survey: RARSurvey): {
  hasCarcinogens: boolean;
  missingEppCount: number;
  shouldTriggerCapa: boolean;
} {
  const workers = Array.isArray(survey.trabajadores) ? survey.trabajadores : [];
  const stats = calculateRARStats(workers);
  const missingEppCount = workers.filter(
    (w) => (w.agentesCodigos?.length || 0) > 0 && w.eppAdecuado === false
  ).length;
  const hasCarcinogens = stats.trabajadoresConCancerigenos > 0;
  return {
    hasCarcinogens,
    missingEppCount,
    shouldTriggerCapa: hasCarcinogens || missingEppCount > 0,
  };
}

export function buildRarCapaPayload(
  survey: RARSurvey,
  referenceDate: Date = new Date()
) {
  const findings = hasRarCriticalFindings(survey);
  const stats = calculateRARStats(survey.trabajadores || []);
  const due = new Date(referenceDate.getTime() + 10 * 24 * 60 * 60 * 1000);
  const dueIso = `${due.getFullYear()}-${String(due.getMonth() + 1).padStart(2, '0')}-${String(due.getDate()).padStart(2, '0')}`;

  const reasons: string[] = [];
  if (findings.hasCarcinogens) {
    reasons.push(
      `${stats.trabajadoresConCancerigenos} trabajador(es) expuesto(s) a agentes cancerígenos (Res. SRT 81/19 — Registro SVRC)`
    );
  }
  if (findings.missingEppCount > 0) {
    reasons.push(
      `${findings.missingEppCount} trabajador(es) expuesto(s) sin EPP adecuado (Res. SRT 299/11)`
    );
  }

  return {
    id: `capa-rar-${Date.now()}`,
    title: `Acción Correctiva RAR — ${survey.razonSocial || 'Establecimiento'}`,
    description: `Desvíos críticos detectados en Nómina de Expuestos RAR (${survey.establecimientoNombre || 'Planta'}): ${reasons.join(' y ')}.`,
    origin: 'Nómina de Expuestos RAR (Res. SRT 37/10 & 81/19)',
    sourceModule: 'rar',
    sourceId: String(survey.id || ''),
    companyName: survey.razonSocial || '',
    sector: survey.establecimientoNombre || 'Planta',
    priority: 'alta',
    severity: 'critica',
    status: 'abierta',
    responsible: survey.profesionalNombre || 'Servicio de Higiene y Seguridad',
    createdAt: referenceDate.toISOString(),
    dueDate: dueIso,
  };
}
