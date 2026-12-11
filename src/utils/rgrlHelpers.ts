import type { RGRLSurvey } from '../types/rgrl';
import { calculateRGRLMetrics } from './rgrlEngine';

function parseLocalMidday(dateStr?: string): Date | null {
  if (!dateStr) return null;
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateStr).trim());
  if (iso) {
    return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]), 12, 0, 0);
  }
  const parsed = new Date(dateStr);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function getRgrlLocalTodayIso(referenceDate: Date = new Date()): string {
  const y = referenceDate.getFullYear();
  const m = String(referenceDate.getMonth() + 1).padStart(2, '0');
  const d = String(referenceDate.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatRgrlLocalDate(dateStr?: string): string {
  if (!dateStr) return '-';
  const d = parseLocalMidday(dateStr);
  if (!d) return String(dateStr);
  return d.toLocaleDateString('es-AR');
}

export interface RgrlAnnualValidity {
  status: 'expired' | 'expiring' | 'valid' | 'unknown';
  daysRemaining: number | null;
  dueDateIso: string | null;
}

/**
 * El RGRL es una Declaración Jurada anual (Res. SRT 463/09).
 * Evalúa vigencia de 1 año desde fechaRelevamiento sin desfase UTC-3.
 */
export function evaluateRgrlAnnualValidity(
  fechaRelevamiento?: string,
  referenceDate: Date = new Date()
): RgrlAnnualValidity {
  const start = parseLocalMidday(fechaRelevamiento);
  if (!start) return { status: 'unknown', daysRemaining: null, dueDateIso: null };

  const due = new Date(start.getFullYear() + 1, start.getMonth(), start.getDate(), 12, 0, 0);
  const refMid = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
    12,
    0,
    0
  );
  const daysRemaining = Math.round((due.getTime() - refMid.getTime()) / (1000 * 60 * 60 * 24));
  const dueDateIso = getRgrlLocalTodayIso(due);

  if (daysRemaining < 0) return { status: 'expired', daysRemaining, dueDateIso };
  if (daysRemaining <= 30) return { status: 'expiring', daysRemaining, dueDateIso };
  return { status: 'valid', daysRemaining, dueDateIso };
}

export function filterRgrlByCompany(
  surveys: RGRLSurvey[],
  activeCompany?: { id?: string; name?: string } | null
): RGRLSurvey[] {
  const list = Array.isArray(surveys) ? surveys : [];
  if (!activeCompany) return list;
  const targetId = String(activeCompany.id || '').trim();
  const targetName = String(activeCompany.name || '').trim().toLowerCase();

  return list.filter((s) => {
    if (!s) return false;
    if (s.id === 'RGRL-SAMPLE-01') return true;
    if (targetId && s.companyId) return String(s.companyId) === targetId;
    const rs = String(s.razonSocial || '').trim().toLowerCase();
    return !rs || (targetName ? rs.includes(targetName) : true);
  });
}

export function buildRgrlCapaPayload(
  survey: RGRLSurvey,
  referenceDate: Date = new Date()
) {
  const metrics = calculateRGRLMetrics(survey.items || []);
  const validity = evaluateRgrlAnnualValidity(survey.fechaRelevamiento, referenceDate);
  const isCritical = metrics.porcentajeCumplimiento < 75 || validity.status === 'expired';
  const due = new Date(referenceDate.getTime() + (isCritical ? 15 : 30) * 24 * 60 * 60 * 1000);
  const dueIso = getRgrlLocalTodayIso(due);

  const nonCompliantPreview = metrics.itemsNoCumple
    .slice(0, 5)
    .map((it) => `[${it.codigo}] ${it.seccion}: ${it.observacion || it.pregunta}`)
    .join('; ');

  const extraCount =
    metrics.noCumpleCount > 5 ? ` (+${metrics.noCumpleCount - 5} ítems adicionales)` : '';

  const parts: string[] = [];
  if (metrics.noCumpleCount > 0) {
    parts.push(
      `${metrics.noCumpleCount} incumplimiento(s) en RGRL (${metrics.porcentajeCumplimiento}% cumplimiento): ${nonCompliantPreview}${extraCount}`
    );
  }
  if (validity.status === 'expired') {
    parts.push(`DDJJ anual RGRL vencida desde ${validity.dueDateIso} (Res. SRT 463/09)`);
  }

  return {
    id: `capa-rgrl-${Date.now()}`,
    title: `Plan de Regularización RGRL (${metrics.porcentajeCumplimiento}%) — ${survey.razonSocial || survey.establecimientoNombre || 'Establecimiento'}`,
    description: `${parts.join('. ') || 'Regularización de desvíos legales del Relevamiento General de Riesgos Laborales.'}`,
    origin: 'RGRL - Plan de Regularización (Res. SRT 463/09)',
    sourceModule: 'rgrl',
    sourceId: String(survey.id || ''),
    companyName: survey.razonSocial || '',
    sector: survey.establecimientoNombre || survey.direccion || 'Establecimiento',
    priority: isCritical ? 'alta' : 'media',
    severity: isCritical ? 'critica' : 'mayor',
    status: 'abierta',
    responsible: survey.profesionalHySNombre || survey.empleadorResponsable || 'Servicio de HyS',
    createdAt: referenceDate.toISOString(),
    dueDate: dueIso,
  };
}
